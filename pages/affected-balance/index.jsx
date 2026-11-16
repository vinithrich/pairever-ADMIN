import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Badge,
  Button,
  Card,
  Col,
  Container,
  Form,
  Modal,
  Row,
  Spinner,
  Table,
} from "react-bootstrap";
import Notiflix from "notiflix";
import { PageHeading } from "@/widgets";
import apiHelper from "@/helper/apiHelper";

/**
 * Affected staff balance.
 *
 * When a user's coins run out mid-call, settlement charges what it can and scales the
 * staff's pay by what was collected. Multiply by zero and a real conversation pays
 * nothing — which is what staff are reporting when they say a call "didn't settle".
 *
 * This screen lists those calls, per staff, and lets an admin put them right. The
 * amount is always recomputed on the server at the moment of approval; what is shown
 * here is display state, and the server refuses the credit if the two disagree.
 */

// Dates are taken from the admin's IST day, not the browser's UTC one — otherwise
// "today" is yesterday for anyone looking before 05:30.
const istDate = (offsetDays = 0) => {
  const now = new Date();
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  ist.setDate(ist.getDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
};

const DATE_PRESETS = [
  { key: "today", label: "Today", from: 0, to: 0 },
  { key: "yesterday", label: "Yesterday", from: -1, to: -1 },
  { key: "week", label: "Last 7 days", from: -6, to: 0 },
  { key: "month", label: "Last 30 days", from: -29, to: 0 },
];

const rupees = (value) =>
  `Rs ${(Number(value) || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const minutes = (value) => `${(Number(value) || 0).toFixed(1)}m`;

// The user the staff was talking to. Clickable when we still have their id — about
// half of older call rows reference users who have since been deleted, and a dead
// link is worse than plain text.
const UserCell = ({ call }) => {
  const label = call.userName || call.userMemberID || "Unknown user";
  const body = (
    <>
      {label}
      {call.userMemberID && (
        <div className="text-muted small">
          <code>{call.userMemberID}</code>
        </div>
      )}
    </>
  );
  if (!call.userId) return <span className="text-muted">{body}</span>;
  return (
    <Link
      href={`/user-management/${call.userId}`}
      className="text-decoration-none fw-semibold"
    >
      {body}
    </Link>
  );
};

const AffectedBalancePage = () => {
  const [range, setRange] = useState(() => ({ from: istDate(0), to: istDate(0) }));
  const [activePreset, setActivePreset] = useState("today");

  const [rows, setRows] = useState([]);
  const [totals, setTotals] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const [history, setHistory] = useState([]);
  const [historyTotals, setHistoryTotals] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  // The staff whose per-call breakdown is open, and the calls themselves.
  const [openStaffId, setOpenStaffId] = useState("");
  const [openCalls, setOpenCalls] = useState([]);
  const [callsLoading, setCallsLoading] = useState(false);

  const [confirm, setConfirm] = useState(null);
  const [crediting, setCrediting] = useState(false);

  const query = useMemo(
    () => `from=${range.from}&to=${range.to}`,
    [range.from, range.to],
  );

  const load = useCallback(async () => {
    setIsLoading(true);
    setOpenStaffId("");
    try {
      const resp = await apiHelper.getRequest(`affected-staff-balance?${query}`);
      if (resp?.status) {
        setRows(resp.data || []);
        setTotals(resp.totals || null);
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to load affected staff");
        setRows([]);
        setTotals(null);
      }
    } catch (err) {
      Notiflix.Notify.failure(err?.message || "Failed to load affected staff");
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      // History is filtered by when the CREDIT was made, which is a different
      // question from when the calls happened — an admin settling Monday's calls on
      // Friday wants to find them under Friday.
      const resp = await apiHelper.getRequest(`affected-balance-history?limit=100`);
      if (resp?.status) {
        setHistory(resp.data || []);
        setHistoryTotals(resp.totals || null);
      }
    } catch (err) {
      Notiflix.Notify.failure(err?.message || "Failed to load credit history");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (showHistory) loadHistory();
  }, [showHistory, loadHistory]);

  const applyPreset = (preset) => {
    setActivePreset(preset.key);
    setRange({ from: istDate(preset.from), to: istDate(preset.to) });
  };

  const toggleCalls = async (staffId) => {
    if (openStaffId === staffId) {
      setOpenStaffId("");
      return;
    }
    setOpenStaffId(staffId);
    setCallsLoading(true);
    try {
      const resp = await apiHelper.getRequest(
        `affected-staff-calls?${query}&staffId=${staffId}`,
      );
      setOpenCalls(resp?.status ? resp.data || [] : []);
    } catch {
      setOpenCalls([]);
    } finally {
      setCallsLoading(false);
    }
  };

  const doCredit = async () => {
    if (!confirm) return;
    setCrediting(true);
    try {
      const body = {
        from: range.from,
        to: range.to,
        // Sent so the server can refuse if the figure moved since this page loaded.
        expectedAmount: confirm.amount,
        ...(confirm.all ? { creditAll: true } : { staffId: confirm.staffId }),
      };
      const resp = await apiHelper.postRequest(
        "credit-affected-staff-balance",
        body,
      );
      if (resp?.status) {
        Notiflix.Notify.success(resp.message || "Balance added");
        setConfirm(null);
        await load();
        if (showHistory) await loadHistory();
      } else {
        Notiflix.Notify.failure(
          resp?.message || "Could not add the balance. Nothing was credited.",
        );
      }
    } catch (err) {
      Notiflix.Notify.failure(err?.message || "Could not add the balance");
    } finally {
      setCrediting(false);
    }
  };

  return (
    <Container fluid className="p-6">
      <PageHeading heading="Affected Staff Balance" />

      <Card className="mb-4">
        <Card.Body>
          <div className="d-flex flex-wrap align-items-end gap-3">
            <div>
              <Form.Label className="small text-muted mb-1">Calls on</Form.Label>
              <div className="d-flex flex-wrap gap-2">
                {DATE_PRESETS.map((preset) => (
                  <Button
                    key={preset.key}
                    size="sm"
                    variant={activePreset === preset.key ? "primary" : "outline-secondary"}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
            </div>
            <div>
              <Form.Label className="small text-muted mb-1">From</Form.Label>
              <Form.Control
                type="date"
                value={range.from}
                onChange={(e) => {
                  setActivePreset("");
                  setRange((r) => ({ ...r, from: e.target.value }));
                }}
              />
            </div>
            <div>
              <Form.Label className="small text-muted mb-1">To</Form.Label>
              <Form.Control
                type="date"
                value={range.to}
                onChange={(e) => {
                  setActivePreset("");
                  setRange((r) => ({ ...r, to: e.target.value }));
                }}
              />
            </div>
            <Button variant="outline-secondary" size="sm" onClick={load}>
              Refresh
            </Button>
            <Button
              variant={showHistory ? "secondary" : "outline-secondary"}
              size="sm"
              onClick={() => setShowHistory((v) => !v)}
            >
              {showHistory ? "Hide history" : "Verify history"}
            </Button>
          </div>
        </Card.Body>
      </Card>

      {totals && (
        <Row className="mb-4 g-3">
          <Col md={3}>
            <Card><Card.Body>
              <div className="text-muted small">Staff affected</div>
              <h4 className="mb-0">{totals.staff}</h4>
            </Card.Body></Card>
          </Col>
          <Col md={3}>
            <Card><Card.Body>
              <div className="text-muted small">Calls</div>
              <h4 className="mb-0">
                {totals.calls}{" "}
                <span className="text-danger fs-6">({totals.unpaidCalls} unpaid)</span>
              </h4>
            </Card.Body></Card>
          </Col>
          <Col md={3}>
            <Card><Card.Body>
              <div className="text-muted small">To credit</div>
              <h4 className="mb-0 text-success">{rupees(totals.amountToCredit)}</h4>
            </Card.Body></Card>
          </Col>
          <Col md={3}>
            <Card><Card.Body>
              <div className="text-muted small">Coins never collected</div>
              <h4 className="mb-0 text-danger">{totals.coinsUncollected}</h4>
            </Card.Body></Card>
          </Col>
        </Row>
      )}

      <Card className="mb-4">
        <Card.Header className="d-flex justify-content-between align-items-center">
          <span>Affected Staff</span>
          {rows.length > 0 && (
            <Button
              size="sm"
              variant="success"
              onClick={() =>
                setConfirm({
                  all: true,
                  staffName: `${rows.length} staff`,
                  calls: totals?.calls || 0,
                  amount: totals?.amountToCredit || 0,
                })
              }
            >
              Add Affected Balance to All
            </Button>
          )}
        </Card.Header>
        <Card.Body className="p-0">
          {isLoading ? (
            <div className="text-center py-5"><Spinner animation="border" /></div>
          ) : rows.length === 0 ? (
            <div className="text-center text-muted py-5">
              No unpaid calls for this period. Anything already credited appears under
              Verify history.
            </div>
          ) : (
            <Table responsive hover className="mb-0">
              <thead className="table-light">
                <tr>
                  <th>#</th>
                  <th>Staff</th>
                  <th>Member ID</th>
                  <th>Calls</th>
                  <th>Duration</th>
                  <th>Should have earned</th>
                  <th>Actually got</th>
                  <th>To credit</th>
                  <th>Rate</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <React.Fragment key={row.staffId}>
                    <tr>
                      <td>{index + 1}</td>
                      <td>{row.staffName || "-"}</td>
                      <td>
                        <code>{row.staffMemberID}</code>
                      </td>
                      <td>
                        {row.calls}
                        {row.unpaidCalls > 0 && (
                          <Badge bg="danger" className="ms-2">
                            {row.unpaidCalls} unpaid
                          </Badge>
                        )}
                      </td>
                      <td>{minutes(row.billedMinutes)}</td>
                      <td>{rupees(row.amountDue)}</td>
                      <td className="text-danger">{rupees(row.amountPaidAtCall)}</td>
                      <td className="text-success fw-bold">
                        {rupees(row.amountToCredit)}
                      </td>
                      <td>
                        <Badge bg={row.rateSource === "staff" ? "info" : "secondary"}>
                          {row.rateSource}
                        </Badge>
                      </td>
                      <td className="text-nowrap">
                        <Button
                          size="sm"
                          variant="outline-secondary"
                          className="me-2"
                          onClick={() => toggleCalls(row.staffId)}
                        >
                          {openStaffId === row.staffId ? "Hide" : "Calls"}
                        </Button>
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() =>
                            setConfirm({
                              staffId: row.staffId,
                              staffName: row.staffName,
                              staffMemberID: row.staffMemberID,
                              calls: row.calls,
                              amount: row.amountToCredit,
                            })
                          }
                        >
                          Add Affected Balance
                        </Button>
                      </td>
                    </tr>
                    {openStaffId === row.staffId && (
                      <tr>
                        <td colSpan={10} className="bg-light">
                          {callsLoading ? (
                            <div className="text-center py-3">
                              <Spinner animation="border" size="sm" />
                            </div>
                          ) : (
                            <Table size="sm" className="mb-0">
                              <thead>
                                <tr>
                                  <th>When</th>
                                  <th>Type</th>
                                  <th>User</th>
                                  <th>Duration</th>
                                  <th>Rate/min</th>
                                  <th>Due</th>
                                  <th>Got</th>
                                  <th>To credit</th>
                                </tr>
                              </thead>
                              <tbody>
                                {openCalls.map((call) => (
                                  <tr key={call.callHistoryId}>
                                    <td>{new Date(call.callAt).toLocaleString()}</td>
                                    <td>
                                      <Badge bg="info">{call.callType}</Badge>
                                    </td>
                                    <td>
                                      <UserCell call={call} />
                                    </td>
                                    <td>{call.billedSeconds}s</td>
                                    <td>{rupees(call.ratePerMinute)}</td>
                                    <td>{rupees(call.amountDue)}</td>
                                    <td className="text-danger">
                                      {rupees(call.amountPaidAtCall)}
                                    </td>
                                    <td className="text-success">
                                      {rupees(call.amountCredited)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </Table>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </Table>
          )}
        </Card.Body>
      </Card>

      {showHistory && (
        <Card className="mb-4">
          <Card.Header className="d-flex justify-content-between align-items-center">
            <span>Credit History</span>
            {historyTotals && (
              <span className="text-muted small">
                {historyTotals.calls} calls &middot; {historyTotals.staff} staff
                &middot; {rupees(historyTotals.amountCredited)} paid back
              </span>
            )}
          </Card.Header>
          <Card.Body className="p-0">
            {historyLoading ? (
              <div className="text-center py-4"><Spinner animation="border" /></div>
            ) : history.length === 0 ? (
              <div className="text-center text-muted py-4">
                Nothing has been credited yet.
              </div>
            ) : (
              <Table responsive hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th>Credited at</th>
                    <th>Staff</th>
                    <th>Member ID</th>
                    <th>User</th>
                    <th>Call</th>
                    <th>Duration</th>
                    <th>Amount</th>
                    <th>Approved by</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row._id}>
                      <td>{new Date(row.createdAt).toLocaleString()}</td>
                      <td>{row.staffName || "-"}</td>
                      <td><code>{row.staffMemberID}</code></td>
                      <td>
                        <UserCell call={row} />
                      </td>
                      <td>
                        <Badge bg="info">{row.callType}</Badge>{" "}
                        <span className="text-muted small">
                          {new Date(row.callAt).toLocaleString()}
                        </span>
                      </td>
                      <td>{row.billedSeconds}s</td>
                      <td className="text-success">{rupees(row.amountCredited)}</td>
                      <td>{row.creditedByName || row.creditedBy || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card.Body>
        </Card>
      )}

      <Modal show={Boolean(confirm)} onHide={() => !crediting && setConfirm(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title>Add affected balance?</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {confirm && (
            <>
              <p className="mb-3">
                This adds{" "}
                <strong className="text-success">{rupees(confirm.amount)}</strong> to{" "}
                <strong>
                  {confirm.all
                    ? confirm.staffName
                    : `${confirm.staffName} (${confirm.staffMemberID})`}
                </strong>
                , covering <strong>{confirm.calls}</strong>{" "}
                {confirm.calls === 1 ? "call" : "calls"} between {range.from} and{" "}
                {range.to}.
              </p>
              <p className="mb-0 text-muted small">
                The money goes to their withdrawable balance. Each call can be credited
                only once, so this cannot be paid twice — but it also cannot be undone
                from here.
              </p>
            </>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={() => setConfirm(null)}
            disabled={crediting}
          >
            Cancel
          </Button>
          <Button variant="success" onClick={doCredit} disabled={crediting}>
            {crediting ? (
              <>
                <Spinner as="span" animation="border" size="sm" className="me-2" />
                Adding...
              </>
            ) : (
              "Yes, add balance"
            )}
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default AffectedBalancePage;
