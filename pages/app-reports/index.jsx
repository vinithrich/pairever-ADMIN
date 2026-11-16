import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  Badge,
  Button,
  ButtonGroup,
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
import TablePagination from "@/components/TablePagination";
import { TrendChart, AppComparisonChart } from "@/components/ReportCharts";
import AppBadge from "@/components/AppBadge";

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "custom", label: "Custom" },
  { key: "all", label: "All Time" },
];

const nf = new Intl.NumberFormat("en-IN");
const money = (v) => `₹${nf.format(Math.round((Number(v) || 0) * 100) / 100)}`;

const todayISO = () => {
  // The backend reads dates as IST calendar days, so default the picker to the
  // admin's IST "today" rather than the browser's UTC date.
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
};

const AppReportsPage = () => {
  const router = useRouter();

  const [apps, setApps] = useState([]);
  const [appName, setAppName] = useState("all");
  // Users and Staff are separate views rather than one long scroll.
  const [view, setView] = useState("users");
  const [period, setPeriod] = useState("today");
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  // Optional time-of-day window, IST. These trim the ENDS of whatever period is
  // selected — they are not repeated per day — so on a multi-day range this is one
  // continuous span, not the same hours on each date.
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");

  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Which metric card is opened as a user list.
  const [segment, setSegment] = useState("joined");
  const [userList, setUserList] = useState(null);
  const [userPage, setUserPage] = useState(1);
  const [userLimit, setUserLimit] = useState(20);
  const [userSearch, setUserSearch] = useState("");
  const [debouncedUserSearch, setDebouncedUserSearch] = useState("");
  const [isUsersLoading, setIsUsersLoading] = useState(false);
  // Only the newest request may write to state — filters change fast and an older
  // response landing late would show the wrong list under the wrong heading.
  const usersRequestRef = useRef(0);

  // ---- staff side (global: staff are shared across every app) ----
  const [staffReport, setStaffReport] = useState(null);
  const [isStaffLoading, setIsStaffLoading] = useState(true);
  const [staffSegment, setStaffSegment] = useState("registered");
  const [staffRows, setStaffRows] = useState(null);
  const [staffPage, setStaffPage] = useState(1);
  const [staffLimit, setStaffLimit] = useState(20);
  const [staffSearch, setStaffSearch] = useState("");
  const [debouncedStaffSearch, setDebouncedStaffSearch] = useState("");
  const [isStaffRowsLoading, setIsStaffRowsLoading] = useState(false);
  const staffRequestRef = useRef(0);

  const [series, setSeries] = useState(null);
  const [isSeriesLoading, setIsSeriesLoading] = useState(true);

  const [languages, setLanguages] = useState(null);
  const [isLanguagesLoading, setIsLanguagesLoading] = useState(true);

  const [compare, setCompare] = useState(false);
  const [summary, setSummary] = useState(null);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);

  const query = useMemo(() => {
    const params = new URLSearchParams({ period });
    if (period === "custom") {
      params.set("from", from);
      params.set("to", to || from);
    }
    // "All Time" has no boundaries to trim, so the server ignores times for it and
    // the inputs are disabled below.
    if (period !== "all") {
      if (startTime) params.set("startTime", startTime);
      if (endTime) params.set("endTime", endTime);
    }
    return params;
  }, [period, from, to, startTime, endTime]);

  useEffect(() => {
    apiHelper
      .getRequest("app-report/apps")
      .then((resp) => setApps(resp?.status ? resp.data || [] : []))
      .catch(() => setApps([]));
  }, []);

  const loadReport = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams(query);
      params.set("appName", appName);
      const resp = await apiHelper.getRequest(`app-report?${params.toString()}`);
      if (resp?.status) {
        setReport(resp.data);
      } else {
        setReport(null);
        Notiflix.Notify.failure(resp?.message || "Failed to load report");
      }
    } finally {
      setIsLoading(false);
    }
  }, [appName, query]);

  const loadSummary = useCallback(async () => {
    setIsSummaryLoading(true);
    try {
      const resp = await apiHelper.getRequest(`app-report/summary?${query.toString()}`);
      if (resp?.status) {
        setSummary(resp);
      } else {
        setSummary(null);
        Notiflix.Notify.failure(resp?.message || "Failed to load comparison");
      }
    } finally {
      setIsSummaryLoading(false);
    }
  }, [query]);

  const loadUsers = useCallback(async () => {
    const requestId = ++usersRequestRef.current;
    setIsUsersLoading(true);
    try {
      const params = new URLSearchParams(query);
      params.set("appName", appName);
      params.set("segment", segment);
      params.set("page", String(userPage));
      params.set("limit", String(userLimit));
      if (debouncedUserSearch) params.set("search", debouncedUserSearch);

      const resp = await apiHelper.getRequest(`app-report/users?${params.toString()}`);
      if (requestId !== usersRequestRef.current) return;

      if (resp?.status) {
        setUserList(resp);
      } else {
        setUserList(null);
        Notiflix.Notify.failure(resp?.message || "Failed to load users");
      }
    } finally {
      if (requestId === usersRequestRef.current) setIsUsersLoading(false);
    }
  }, [appName, query, segment, userPage, userLimit, debouncedUserSearch]);

  // One request after typing stops, rather than one per keystroke.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedUserSearch(userSearch.trim());
      setUserPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [userSearch]);

  // Changing app, period or segment restarts the list at page 1.
  useEffect(() => {
    setUserPage(1);
  }, [appName, query, segment]);

  const loadSeries = useCallback(async () => {
    setIsSeriesLoading(true);
    try {
      const params = new URLSearchParams(query);
      params.set("appName", appName);
      const resp = await apiHelper.getRequest(`app-report/series?${params.toString()}`);
      setSeries(resp?.status ? resp.data : null);
    } finally {
      setIsSeriesLoading(false);
    }
  }, [appName, query]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const loadLanguages = useCallback(async () => {
    setIsLanguagesLoading(true);
    try {
      const params = new URLSearchParams(query);
      params.set("appName", appName);
      const resp = await apiHelper.getRequest(`app-report/languages?${params.toString()}`);
      setLanguages(resp?.status ? resp.data : null);
    } finally {
      setIsLanguagesLoading(false);
    }
  }, [appName, query]);

  useEffect(() => {
    if (view === "users") loadSeries();
  }, [view, loadSeries]);

  useEffect(() => {
    if (view === "users") loadLanguages();
  }, [view, loadLanguages]);

  // Only fetch what the visible view needs — the hidden report should not be
  // issuing queries against a 300k-user collection in the background.
  useEffect(() => {
    if (view === "users") loadUsers();
  }, [view, loadUsers]);

  const loadStaffReport = useCallback(async () => {
    setIsStaffLoading(true);
    try {
      const resp = await apiHelper.getRequest(`staff-report-overview?${query.toString()}`);
      setStaffReport(resp?.status ? resp.data : null);
    } finally {
      setIsStaffLoading(false);
    }
  }, [query]);

  const loadStaffRows = useCallback(async () => {
    const requestId = ++staffRequestRef.current;
    setIsStaffRowsLoading(true);
    try {
      const params = new URLSearchParams(query);
      params.set("segment", staffSegment);
      params.set("page", String(staffPage));
      params.set("limit", String(staffLimit));
      if (debouncedStaffSearch) params.set("search", debouncedStaffSearch);

      const resp = await apiHelper.getRequest(`staff-report-overview/rows?${params.toString()}`);
      if (requestId !== staffRequestRef.current) return;
      setStaffRows(resp?.status ? resp : null);
    } finally {
      if (requestId === staffRequestRef.current) setIsStaffRowsLoading(false);
    }
  }, [query, staffSegment, staffPage, staffLimit, debouncedStaffSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedStaffSearch(staffSearch.trim());
      setStaffPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [staffSearch]);

  useEffect(() => {
    setStaffPage(1);
  }, [query, staffSegment]);

  useEffect(() => {
    if (view === "staff") loadStaffReport();
  }, [view, loadStaffReport]);

  useEffect(() => {
    if (view === "staff") loadStaffRows();
  }, [view, loadStaffRows]);

  useEffect(() => {
    if (compare) loadSummary();
  }, [compare, loadSummary]);

  const m = report?.metrics || {};

  // "Notify users" modal.
  const [push, setPush] = useState(null); // { audienceFilter, label }
  const [pushForm, setPushForm] = useState({ title: "", body: "" });
  // Holds the KEY of the chosen window, not a number — the windows differ per
  // audience and some are bands rather than "last N". Never defaults to
  // "anytime": of 51,673 users who have exhausted their free coins only ~220
  // did so today, and re-sending to the churned rest is how a campaign becomes
  // spam. openPush resets it to the audience's own first (narrowest) option.
  const [pushWindow, setPushWindow] = useState("");
  const [pushReach, setPushReach] = useState(null);
  const [isSendingPush, setIsSendingPush] = useState(false);

  // Which cards can be notified, and the audience each one sends to. Only cards
  // whose message would be TRUE for everyone in the audience are listed here:
  //
  //  free            — bonus coins run out, never paid. "Top up to keep
  //                    talking" is true for them; someone still holding coins
  //                    has no reason to act, and a paying user should not be
  //                    asked.
  //  deposit_pending — opened checkout and left without paying. "Finish your
  //                    payment" is true for them, and they already chose a pack
  //                    and saw the price, so this is the highest-intent
  //                    audience on the page.
  //
  // Neither audience is period-scoped, so both can be far larger than the
  // number on the card. The modal sizes the real audience before anything sends.
  const PUSH_AUDIENCE = {
    free: "free_coins_exhausted",
    deposit_pending: "deposit_in_process",
  };

  // Per-audience modal wording and windows, kept together so a label can never
  // describe a different window than the one it sends. "Ran out" and "left a
  // payment unpaid" are different events, and labelling one as the other is how
  // an admin sends to the wrong people.
  //
  // The first option in each list is the default, so it is the narrowest.
  //
  // minAgeMinutes is what makes the recovery band work: somebody who opened
  // checkout two minutes ago is most likely still on the gateway's page, and
  // telling them to finish a payment they are in the middle of making is worse
  // than saying nothing. Holding the message back 15 minutes waits until they
  // have actually walked away.
  const PUSH_COPY = {
    free_coins_exhausted: {
      title: "Notify users who ran out of free coins",
      note: '"Ran out" is judged by their last call, since that is when the coins were spent.',
      windows: [
        { key: "24h", label: "Ran out in the last 24 hours", withinMinutes: 1440 },
        { key: "3d", label: "Ran out in the last 3 days", withinMinutes: 4320 },
        { key: "7d", label: "Ran out in the last 7 days", withinMinutes: 10080 },
        { key: "30d", label: "Ran out in the last 30 days", withinMinutes: 43200 },
        { key: "all", label: "Everyone who has ever run out" },
      ],
    },
    deposit_in_process: {
      title: "Notify users who started a deposit but never paid",
      note: "Judged by when the payment was opened. Anyone who completed a payment inside the window is excluded — they abandoned one attempt and succeeded on another.",
      windows: [
        {
          key: "15-30m",
          label: "Left unpaid 15–30 minutes ago — recovery window",
          withinMinutes: 30,
          minAgeMinutes: 15,
        },
        {
          key: "15m-2h",
          label: "Left unpaid 15 minutes to 2 hours ago",
          withinMinutes: 120,
          minAgeMinutes: 15,
        },
        { key: "30m", label: "Left unpaid in the last 30 minutes", withinMinutes: 30 },
        { key: "1h", label: "Left unpaid in the last hour", withinMinutes: 60 },
        { key: "24h", label: "Left unpaid in the last 24 hours", withinMinutes: 1440 },
        { key: "7d", label: "Left unpaid in the last 7 days", withinMinutes: 10080 },
        { key: "all", label: "Everyone with an unpaid payment who has never paid" },
      ],
    },
  };

  // Falls back rather than reading off null: the modal's children are still
  // evaluated on the render where `push` is cleared.
  const pushCopy = PUSH_COPY[push?.audienceFilter] || PUSH_COPY.free_coins_exhausted;
  const pushWindowOption =
    pushCopy.windows.find((w) => w.key === pushWindow) || pushCopy.windows[0];

  // Eight fixed columns in the user list, plus two for the segments that add a
  // pair of their own. Derived rather than written into each colSpan, which is
  // how the two placeholder rows drift apart from the header.
  const userColSpan = 8 + (["deposited", "deposit_pending"].includes(segment) ? 2 : 0);

  const cards = [
    { label: "Users Joined", value: nf.format(m.joinedUsers || 0), hint: "New sign-ups in this period", segment: "joined" },
    { label: "Verified Users", value: nf.format(m.joinedVerifiedUsers || 0), hint: "Of those, OTP verified", segment: "verified" },
    { label: "Deposit Users", value: nf.format(m.depositUsers || 0), hint: "Unique users who completed a deposit", segment: "deposited" },
    // Deposits is a count of payments, not of people, so it has no user list.
    { label: "Deposits", value: nf.format(m.deposits || 0), hint: `${money(m.depositAmount)} collected`, segment: null },
    // Opened checkout in this period and walked away without paying. Excludes
    // anyone who paid by another attempt in the same period.
    {
      label: "Started, Not Paid",
      value: nf.format(m.pendingDepositUsers || 0),
      hint: `${money(m.pendingDepositAmount)} left unpaid`,
      segment: "deposit_pending",
    },
    { label: "Users on Calls", value: nf.format(m.callingUsers || 0), hint: "Made an audio/video call", segment: "calling" },
    { label: "Free-Call Users", value: nf.format(m.freeCallUsers || 0), hint: "Bonus coins only — never deposited", segment: "free" },
  ];

  const sm = staffReport?.metrics || {};
  const staffCards = [
    { label: "Staff Registered", value: nf.format(sm.registered || 0), hint: "New staff sign-ups", segment: "registered" },
    { label: "Registration Complete", value: nf.format(sm.verified || 0), hint: "Submitted every registration form", segment: "verified" },
    { label: "Pending Approval", value: nf.format(sm.pendingFromPeriod || 0), hint: `${nf.format(sm.pendingApprovalBacklog || 0)} pending in total`, segment: "pending" },
    { label: "Approved", value: nf.format(sm.approvedInPeriod || 0), hint: "Approved in this period", segment: "approved" },
    { label: "Withdrawals Paid", value: nf.format(sm.withdrawCompleted || 0), hint: `${money(sm.withdrawCompletedAmount)} paid out`, segment: "withdraw_completed" },
    { label: "Withdrawals Pending", value: nf.format(sm.withdrawPending || 0), hint: `${money(sm.withdrawPendingAmount)} awaiting approval`, segment: "withdraw_pending" },
  ];

  const openPush = (card) => {
    const audienceFilter = PUSH_AUDIENCE[card.segment];
    if (!audienceFilter) return;
    setPush({ audienceFilter, label: card.label });
    setPushForm({ title: "", body: "" });
    // Each audience has its own windows, so reset to that audience's first
    // (narrowest) one rather than carrying a key over from the other modal.
    setPushWindow(PUSH_COPY[audienceFilter].windows[0].key);
  };

  // Re-sized whenever the modal opens or the window changes, so the number on
  // screen always describes what the Send button would actually do.
  useEffect(() => {
    if (!push) return;
    let cancelled = false;
    setPushReach(null);
    const params = new URLSearchParams({
      audienceFilter: push.audienceFilter,
      appName,
    });
    // Omitted rather than sent as 0, so the request says only what it means.
    if (pushWindowOption.withinMinutes) {
      params.set("withinMinutes", String(pushWindowOption.withinMinutes));
    }
    if (pushWindowOption.minAgeMinutes) {
      params.set("minAgeMinutes", String(pushWindowOption.minAgeMinutes));
    }
    apiHelper
      .getAdminRequest(`push/audience-reach?${params.toString()}`)
      .then((resp) => {
        if (!cancelled && resp?.success) setPushReach(resp.data);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [push, pushWindowOption.key, appName]);

  const sendPush = async () => {
    if (!pushForm.title.trim() || !pushForm.body.trim()) {
      Notiflix.Notify.warning("A title and message are required");
      return;
    }
    setIsSendingPush(true);
    try {
      const resp = await apiHelper.postAdminRequest("push/send", {
        title: pushForm.title.trim(),
        body: pushForm.body.trim(),
        roleTarget: "user",
        userFilter: push.audienceFilter,
        // Must be the same two values the reach lookup used, or the admin
        // approves one number and sends to another.
        withinMinutes: pushWindowOption.withinMinutes || 0,
        minAgeMinutes: pushWindowOption.minAgeMinutes || 0,
      });
      if (resp?.success) {
        Notiflix.Notify.success("Notification queued");
        setPush(null);
      } else {
        Notiflix.Notify.failure(resp?.message || "Could not queue the notification");
      }
    } finally {
      setIsSendingPush(false);
    }
  };

  const COLUMNS = [
    ["Application", (row) => row.app.name, "text-start"],
    ["Joined", (row) => nf.format(row.metrics.joinedUsers)],
    ["Verified", (row) => nf.format(row.metrics.joinedVerifiedUsers)],
    ["Deposit Users", (row) => nf.format(row.metrics.depositUsers)],
    ["Deposits", (row) => nf.format(row.metrics.deposits)],
    ["Amount", (row) => money(row.metrics.depositAmount)],
    ["Not Paid", (row) => nf.format(row.metrics.pendingDepositUsers || 0)],
    ["Unpaid Amt", (row) => money(row.metrics.pendingDepositAmount)],
    ["On Calls", (row) => nf.format(row.metrics.callingUsers)],
    ["Free Call", (row) => nf.format(row.metrics.freeCallUsers)],
    ["Total Users", (row) => nf.format(row.metrics.totalUsers)],
  ];

  return (
    <Container fluid className="p-6">
      <div className="go_back">
        <i className="nav-icon fe fe-arrow-left-circle me-2 text-white" onClick={() => router.back()} />
        <PageHeading heading="App Reports" />
      </div>

      {/* ---------------- Filters ---------------- */}
      <Card className="shadow-sm mt-4 mb-4">
        <Card.Body className="p-4">
          <Row className="g-3 align-items-end">
            <Col md={4} lg={3}>
              <Form.Label className="fw-bold small mb-1">Application</Form.Label>
              <Form.Select value={appName} onChange={(e) => setAppName(e.target.value)}>
                <option value="all">All Applications</option>
                {apps.map((app) => (
                  <option key={app.id} value={app.id}>{app.name}</option>
                ))}
              </Form.Select>
              {view === "staff" && (
                <div className="text-muted small mt-1">
                  Staff figures ignore this selector
                </div>
              )}
            </Col>

            <Col md={8} lg={5}>
              <Form.Label className="fw-bold small mb-1 d-block">Period</Form.Label>
              <ButtonGroup className="flex-wrap">
                {PERIODS.map((p) => (
                  <Button
                    key={p.key}
                    size="sm"
                    variant={period === p.key ? "primary" : "outline-secondary"}
                    onClick={() => setPeriod(p.key)}
                  >
                    {p.label}
                  </Button>
                ))}
              </ButtonGroup>
            </Col>

            {period === "custom" && (
              <>
                <Col sm={6} md={4} lg={2}>
                  <Form.Label className="fw-bold small mb-1">From</Form.Label>
                  <Form.Control type="date" value={from} max={to || todayISO()} onChange={(e) => setFrom(e.target.value)} />
                </Col>
                <Col sm={6} md={4} lg={2}>
                  <Form.Label className="fw-bold small mb-1">To</Form.Label>
                  <Form.Control type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
                </Col>
              </>
            )}

            <Col sm={6} md={4} lg={2}>
              <Form.Label className="fw-bold small mb-1">Start time</Form.Label>
              <Form.Control
                type="time"
                value={startTime}
                disabled={period === "all"}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </Col>
            <Col sm={6} md={4} lg={2}>
              <Form.Label className="fw-bold small mb-1">End time</Form.Label>
              <Form.Control
                type="time"
                value={endTime}
                disabled={period === "all"}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </Col>
            {(startTime || endTime) && period !== "all" && (
              <Col xs={12}>
                <div className="text-muted small mt-1">
                  Times are IST and trim the ends of the selected period
                  {period === "custom" && from !== to
                    ? " — this is one continuous window, not the same hours on each day."
                    : "."}{" "}
                  <Button
                    variant="link"
                    size="sm"
                    className="p-0 align-baseline"
                    onClick={() => {
                      setStartTime("");
                      setEndTime("");
                    }}
                  >
                    Clear times
                  </Button>
                </div>
              </Col>
            )}
          </Row>

          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-3">
            <div className="text-muted small">
              {report?.period?.label ? (
                <>
                  Showing <span className="fw-semibold">{report.app.name}</span> ·{" "}
                  <Badge bg="dark">{report.period.label}</Badge>{" "}
                  {report.period.startsAt && (
                    <>
                      {new Date(report.period.startsAt).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })}
                      {" – "}
                      {new Date(new Date(report.period.endsAt).getTime() - 1).toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })}
                      {(report.period.startTime || report.period.endTime) &&
                        ` ${report.period.startTime || "00:00"}–${report.period.endTime || "24:00"}`}
                      {" (IST)"}
                    </>
                  )}
                </>
              ) : (
                "Loading..."
              )}
            </div>
            <div className="d-flex gap-2 flex-wrap">
              <ButtonGroup size="sm">
                {[
                  { key: "users", label: "User Report" },
                  { key: "staff", label: "Staff Report" },
                ].map((v) => (
                  <Button
                    key={v.key}
                    variant={view === v.key ? "primary" : "outline-secondary"}
                    onClick={() => setView(v.key)}
                  >
                    {v.label}
                  </Button>
                ))}
              </ButtonGroup>
              {view === "users" && (
              <Button size="sm" variant={compare ? "primary" : "outline-primary"} onClick={() => setCompare((v) => !v)}>
                {compare ? "Hide comparison" : "Compare all apps"}
              </Button>
              )}
              <Button size="sm" variant="outline-secondary" onClick={loadReport} disabled={isLoading}>
                {isLoading ? "Refreshing..." : "Refresh"}
              </Button>
            </div>
          </div>
        </Card.Body>
      </Card>

      {view === "users" && (
        <>
      {/* ---------------- Metric cards ---------------- */}
      <Row className="g-3 mb-4">
        {cards.map((card) => {
          const active = card.segment && card.segment === segment;
          // Seven cards now, and the unpaid hint carries a full rupee amount —
          // four per row rather than six keeps it on one line.
          return (
            <Col key={card.label} xs={6} md={4} xl={3}>
              <Card
                className={`border-0 shadow-sm h-100 ${active ? "border-primary" : ""}`}
                style={{
                  cursor: card.segment ? "pointer" : "default",
                  outline: active ? "2px solid var(--bs-primary)" : "none",
                }}
                onClick={() => card.segment && setSegment(card.segment)}
                title={card.segment ? "Click to list these users" : undefined}
              >
                <Card.Body className="py-3">
                  <div className="text-muted small">{card.label}</div>
                  <div className="fs-3 fw-bold d-flex align-items-center gap-2">
                    {isLoading ? <Spinner animation="border" size="sm" /> : card.value}
                  </div>
                  <div className="text-muted small">{card.hint}</div>
                  {card.segment && (
                    <div className="d-flex align-items-center gap-3 mt-1">
                      <span className="small text-primary">
                        {active ? "Showing below" : "View users"}
                      </span>
                      {PUSH_AUDIENCE[card.segment] && (
                        <span
                          className="small text-warning"
                          role="button"
                          onClick={(e) => {
                            // The card itself switches the list; this must not
                            // do both at once.
                            e.stopPropagation();
                            openPush(card);
                          }}
                        >
                          Notify users
                        </span>
                      )}
                    </div>
                  )}
                </Card.Body>
              </Card>
            </Col>
          );
        })}
      </Row>

      {/* ---------------- Trend ---------------- */}
      <Row className="g-3 mb-4">
        <Col xs={12} xl={compare ? 7 : 12}>
          <TrendChart
            points={series?.points || []}
            granularity={series?.granularity}
            title={`${report?.app?.name || ""} — ${report?.period?.label || ""}`}
            subtitle={
              isSeriesLoading
                ? "Loading..."
                : series?.granularity === "hour"
                  ? "By hour (IST)"
                  : "By day (IST)"
            }
          />
        </Col>
        {compare && (
          <Col xs={12} xl={5}>
            <AppComparisonChart
              rows={summary?.data || []}
              title="Applications compared"
              subtitle={report?.period?.label}
            />
          </Col>
        )}
      </Row>

      {/* ---------------- All-time context ---------------- */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="d-flex flex-wrap gap-5 py-3">
          <div>
            <div className="text-muted small">Total users (all time)</div>
            <div className="fs-4 fw-bold">{nf.format(m.totalUsers || 0)}</div>
          </div>
          <div>
            <div className="text-muted small">Total verified users (all time)</div>
            <div className="fs-4 fw-bold">{nf.format(m.totalVerifiedUsers || 0)}</div>
          </div>
          <div>
            <div className="text-muted small">Deposit coins issued</div>
            <div className="fs-4 fw-bold">{nf.format(m.depositCoins || 0)}</div>
          </div>
          <div>
          
          </div>
        </Card.Body>
      </Card>

      {/* ---------------- Language breakdown ---------------- */}
      <Card className="shadow-sm mb-4">
        <Card.Body>
          <div className="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
            <div>
              <h5 className="mb-1">Users and deposits by language</h5>
              <p className="text-muted small mb-0">
                Users of each language, and what they deposited in{" "}
                {report?.period?.label || "this period"}.
              </p>
            </div>
            {isLanguagesLoading && <Spinner animation="border" size="sm" />}
          </div>

          <div className="table-responsive">
            <Table hover className="mb-0 align-middle text-nowrap">
              <thead className="table-light">
                <tr>
                  <th>Language</th>
                  <th className="text-end">Total Users</th>
                  <th className="text-end">Joined</th>
                  <th className="text-end">Verified</th>
                  <th className="text-end">Deposit Users</th>
                  <th className="text-end">Deposits</th>
                  <th className="text-end">Amount</th>
                </tr>
              </thead>
              <tbody>
                {isLanguagesLoading && !languages ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4">
                      Building language report...
                    </td>
                  </tr>
                ) : !languages?.rows?.length ? (
                  <tr>
                    <td colSpan={7} className="text-center py-4">
                      No data
                    </td>
                  </tr>
                ) : (
                  languages.rows.map((row) => (
                      <tr key={row.language} className={row.isDeleted ? "text-muted" : ""}>
                        <td className="fw-semibold">
                          {row.language}
                          {row.isDeleted && (
                            <span
                              className="badge bg-secondary ms-2 fw-normal"
                              title="These users deposited, then their account was deleted. The money is still counted; they have no language."
                            >
                              no account
                            </span>
                          )}
                        </td>
                        <td className="text-end">{nf.format(row.totalUsers)}</td>
                        <td className="text-end">{nf.format(row.joinedUsers)}</td>
                        <td className="text-end">{nf.format(row.verifiedUsers)}</td>
                        <td className="text-end">{nf.format(row.depositUsers)}</td>
                        <td className="text-end">{nf.format(row.deposits)}</td>
                        <td className="text-end fw-semibold">{money(row.depositAmount)}</td>
                      </tr>
                  ))
                )}
              </tbody>
              {languages?.totals && (
                <tfoot className="table-light fw-bold">
                  <tr>
                    <td>Total</td>
                    <td className="text-end">{nf.format(languages.totals.totalUsers)}</td>
                    <td className="text-end">{nf.format(languages.totals.joinedUsers)}</td>
                    <td className="text-end">{nf.format(languages.totals.verifiedUsers)}</td>
                    <td className="text-end">{nf.format(languages.totals.depositUsers)}</td>
                    <td className="text-end">{nf.format(languages.totals.deposits)}</td>
                    <td className="text-end">{money(languages.totals.depositAmount)}</td>
                  </tr>
                </tfoot>
              )}
            </Table>
          </div>
        </Card.Body>
      </Card>

      {/* ---------------- Users behind the numbers ---------------- */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="pb-0">
          <div className="d-flex align-items-start justify-content-between flex-wrap gap-3">
            <div>
              <h4 className="mb-1">
                {userList?.label || "Users"}{" "}
                {userList ? <Badge bg="primary">{nf.format(userList.total)}</Badge> : null}
              </h4>
              <p className="text-muted small mb-3">
                {report?.app?.name} · {report?.period?.label} — click a card above to
                switch which users are listed
              </p>
            </div>

            <div className="d-flex align-items-end gap-2 flex-wrap">
              <div>
                {/* The same selector as the top of the page, bound to the same
                    state. Repeated here because this is where the question
                    "which app is this user from" actually gets asked, and
                    scrolling back up to change it loses your place in the list. */}
                <Form.Label className="small mb-1">App</Form.Label>
                <Form.Select
                  size="sm"
                  value={appName}
                  onChange={(e) => {
                    setAppName(e.target.value);
                    setUserPage(1);
                  }}
                  style={{ minWidth: 150 }}
                >
                  <option value="all">All Applications</option>
                  {apps.map((app) => (
                    <option key={app.id} value={app.id}>{app.name}</option>
                  ))}
                </Form.Select>
              </div>
              <div>
                <Form.Label className="small mb-1">Search</Form.Label>
                <Form.Control
                  size="sm"
                  type="search"
                  placeholder="Name, phone or member ID"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  style={{ minWidth: 220 }}
                />
              </div>
              <div>
                <Form.Label className="small mb-1">Rows</Form.Label>
                <Form.Select
                  size="sm"
                  value={userLimit}
                  onChange={(e) => {
                    setUserLimit(Number(e.target.value));
                    setUserPage(1);
                  }}
                  style={{ width: 90 }}
                >
                  {[20, 50, 100].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </Form.Select>
              </div>
              {isUsersLoading && <Spinner animation="border" size="sm" className="mb-2" />}
            </div>
          </div>
        </Card.Body>

        <Table responsive hover className="text-nowrap mb-0 align-middle">
          <thead className="table-light">
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Phone</th>
              <th>App</th>
              <th>Member ID</th>
              <th>Verified</th>
              <th className="text-end">Coin Balance</th>
              {segment === "deposited" && <th className="text-end">Deposits</th>}
              {segment === "deposited" && <th className="text-end">Amount</th>}
              {segment === "deposit_pending" && <th className="text-end">Left Unpaid</th>}
              {segment === "deposit_pending" && <th>Last Attempt</th>}
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {isUsersLoading && !userList?.data?.length ? (
              <tr>
                <td colSpan={userColSpan} className="text-center py-4 text-muted">
                  Loading users...
                </td>
              </tr>
            ) : !userList?.data?.length ? (
              <tr>
                <td colSpan={userColSpan} className="text-center py-4 text-muted">
                  No users found for this selection.
                </td>
              </tr>
            ) : (
              userList.data.map((user, index) => (
                <tr key={user._id}>
                  <td className="text-muted">
                    {(userList.page - 1) * userList.limit + index + 1}
                  </td>
                  <td className="fw-semibold">{user.name || "-"}</td>
                  <td>{user.phone || "-"}</td>
                  <td>
                    <AppBadge appName={user.appName} label={user.appLabel} muted="-" />
                  </td>
                  <td className="text-muted small">{user.memberID || "-"}</td>
                  <td>
                    <Badge bg={user.isVerified ? "success" : "secondary"}>
                      {user.isVerified ? "Yes" : "No"}
                    </Badge>
                  </td>
                  <td className="text-end">{nf.format(user.coinBalance)}</td>
                  {segment === "deposited" && (
                    <td className="text-end">{nf.format(user.depositsInPeriod)}</td>
                  )}
                  {segment === "deposited" && (
                    <td className="text-end">{money(user.depositAmountInPeriod)}</td>
                  )}
                  {segment === "deposit_pending" && (
                    <td className="text-end">
                      <span className="fw-semibold text-warning">
                        {money(user.pendingAmountInPeriod)}
                      </span>
                      {user.pendingAttemptsInPeriod > 1 && (
                        <div className="text-muted small">
                          {user.pendingAttemptsInPeriod} attempts
                        </div>
                      )}
                    </td>
                  )}
                  {segment === "deposit_pending" && (
                    <td className="small">
                      {user.lastPendingAt
                        ? new Date(user.lastPendingAt).toLocaleString("en-GB", {
                            timeZone: "Asia/Kolkata",
                            day: "2-digit",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "-"}
                    </td>
                  )}
                  <td>
                    {user.createdAt
                      ? new Date(user.createdAt).toLocaleString("en-GB", {
                          timeZone: "Asia/Kolkata",
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>

        {userList?.totalPages > 1 && (
          <TablePagination
            currentPage={userList.page}
            totalPages={userList.totalPages}
            onPageChange={(page) => setUserPage(page)}
          />
        )}
      </Card>

      {/* ---------------- Comparison ---------------- */}
      {compare && (
        <Card className="shadow-sm">
          <Card.Body className="d-flex align-items-center justify-content-between pb-0">
            <div>
              <h4 className="mb-1">All Applications</h4>
              <p className="text-muted small mb-3">
                Same period, every registered app{isSummaryLoading ? " · loading..." : ""}
              </p>
            </div>
            <Button size="sm" variant="outline-secondary" onClick={loadSummary} disabled={isSummaryLoading}>
              {isSummaryLoading ? "Refreshing..." : "Refresh"}
            </Button>
          </Card.Body>
          <Table responsive className="text-nowrap mb-0 align-middle">
            <thead className="table-light">
              <tr>
                {COLUMNS.map(([label], i) => (
                  <th key={label} className={i === 0 ? "" : "text-end"}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {isSummaryLoading && !summary ? (
                <tr><td colSpan={COLUMNS.length} className="text-center py-4">Building comparison...</td></tr>
              ) : !summary?.data?.length ? (
                <tr><td colSpan={COLUMNS.length} className="text-center py-4">No data</td></tr>
              ) : (
                summary.data.map((row) => (
                  <tr
                    key={row.app.id}
                    className={row.app.id === appName ? "table-active" : ""}
                    style={{ cursor: "pointer" }}
                    onClick={() => setAppName(row.app.id)}
                  >
                    {COLUMNS.map(([label, get], i) => (
                      <td key={label} className={i === 0 ? "fw-semibold" : "text-end"}>{get(row)}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
            {summary?.totals && (
              <tfoot className="table-light fw-bold">
                <tr>
                  <td>All apps</td>
                  <td className="text-end">{nf.format(summary.totals.joinedUsers)}</td>
                  <td className="text-end">{nf.format(summary.totals.joinedVerifiedUsers)}</td>
                  <td className="text-end">{nf.format(summary.totals.depositUsers)}</td>
                  <td className="text-end">{nf.format(summary.totals.deposits)}</td>
                  <td className="text-end">{money(summary.totals.depositAmount)}</td>
                  <td className="text-end">{nf.format(summary.totals.pendingDepositUsers || 0)}</td>
                  <td className="text-end">{money(summary.totals.pendingDepositAmount)}</td>
                  <td className="text-end">{nf.format(summary.totals.callingUsers)}</td>
                  <td className="text-end">{nf.format(summary.totals.freeCallUsers)}</td>
                  <td className="text-end">{nf.format(summary.totals.totalUsers)}</td>
                </tr>
              </tfoot>
            )}
          </Table>
        </Card>
      )}
        </>
      )}

      {view === "staff" && (
        <>
      {/* ---------------- Staff report (global) ---------------- */}
      <div className="d-flex align-items-center gap-2 mb-3 mt-5">
        <h3 className="mb-0 text-white">Staff Report</h3>
        <Badge bg="secondary">All apps</Badge>
        {isStaffLoading && <Spinner animation="border" size="sm" />}
      </div>
      <p className="text-muted small">
        Staff and withdrawals are shared across every application, so these figures do
        not change with the Application selector above. Period filter still applies.
      </p>

      <Row className="g-3 mb-4">
        {staffCards.map((card) => {
          const active = card.segment === staffSegment;
          return (
            <Col key={card.label} xs={6} md={4} xl={2}>
              <Card
                className="border-0 shadow-sm h-100"
                style={{ cursor: "pointer", outline: active ? "2px solid var(--bs-primary)" : "none" }}
                onClick={() => setStaffSegment(card.segment)}
                title="Click to list these rows"
              >
                <Card.Body className="py-3">
                  <div className="text-muted small">{card.label}</div>
                  <div className="fs-3 fw-bold d-flex align-items-center gap-2">
                    {isStaffLoading ? <Spinner animation="border" size="sm" /> : card.value}
                  </div>
                  <div className="text-muted small">{card.hint}</div>
                  <div className="small text-primary mt-1">
                    {active ? "Showing below" : "View list"}
                  </div>
                </Card.Body>
              </Card>
            </Col>
          );
        })}
      </Row>

      <Card className="shadow-sm mb-4">
        <Card.Body className="pb-0">
          <div className="d-flex align-items-start justify-content-between flex-wrap gap-3">
            <div>
              <h4 className="mb-1">
                {staffRows?.label || "Staff"}{" "}
                {staffRows ? <Badge bg="primary">{nf.format(staffRows.total)}</Badge> : null}
              </h4>
              <p className="text-muted small mb-3">{report?.period?.label}</p>
            </div>
            <div className="d-flex align-items-end gap-2 flex-wrap">
              <div>
                <Form.Label className="small mb-1">Search</Form.Label>
                <Form.Control
                  size="sm"
                  type="search"
                  placeholder="Name, phone or member ID"
                  value={staffSearch}
                  onChange={(e) => setStaffSearch(e.target.value)}
                  style={{ minWidth: 220 }}
                />
              </div>
              <div>
                <Form.Label className="small mb-1">Rows</Form.Label>
                <Form.Select
                  size="sm"
                  value={staffLimit}
                  onChange={(e) => { setStaffLimit(Number(e.target.value)); setStaffPage(1); }}
                  style={{ width: 90 }}
                >
                  {[20, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
                </Form.Select>
              </div>
              {isStaffRowsLoading && <Spinner animation="border" size="sm" className="mb-2" />}
            </div>
          </div>
        </Card.Body>

        <Table responsive hover className="text-nowrap mb-0 align-middle">
          <thead className="table-light">
            <tr>
              <th>#</th>
              <th>Name</th>
              <th>Phone</th>
              <th>Member ID</th>
              {staffRows?.kind === "withdrawals" ? (
                <>
                  <th className="text-end">Requested</th>
                  <th className="text-end">Payout</th>
                  <th>Status</th>
                </>
              ) : (
                <>
                  <th>Language</th>
                  <th>Registration</th>
                  <th>Approval</th>
                  <th className="text-end">Pending Balance</th>
                </>
              )}
              <th>{staffRows?.kind === "withdrawals" ? "Requested On" : "Registered"}</th>
            </tr>
          </thead>
          <tbody>
            {isStaffRowsLoading && !staffRows?.data?.length ? (
              <tr><td colSpan={9} className="text-center py-4 text-muted">Loading...</td></tr>
            ) : !staffRows?.data?.length ? (
              <tr><td colSpan={9} className="text-center py-4 text-muted">Nothing found for this selection.</td></tr>
            ) : (
              staffRows.data.map((row, index) => (
                <tr key={row._id}>
                  <td className="text-muted">{(staffRows.page - 1) * staffRows.limit + index + 1}</td>
                  <td className="fw-semibold">{row.name || "-"}</td>
                  <td>{row.phone || "-"}</td>
                  <td className="text-muted small">{row.memberID || "-"}</td>
                  {staffRows.kind === "withdrawals" ? (
                    <>
                      <td className="text-end">{money(row.requestedAmount)}</td>
                      <td className="text-end">{money(row.amount)}</td>
                      <td>
                        <Badge bg={row.status === "1" ? "success" : row.status === "2" ? "danger" : "warning"} text={row.status === "0" ? "dark" : undefined}>
                          {row.status === "1" ? "Paid" : row.status === "2" ? "Rejected" : "Pending"}
                        </Badge>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{row.language || "-"}</td>
                      <td>
                        {/* Every registration form submitted — a different
                            question from "phone confirmed by OTP". */}
                        <Badge bg={row.registrationComplete ? "success" : "secondary"}>
                          {row.registrationComplete ? "Complete" : "Incomplete"}
                        </Badge>
                      </td>
                      <td>
                        <Badge bg={row.isApproved === "1" ? "success" : row.isApproved === "2" ? "danger" : "warning"} text={row.isApproved === "0" ? "dark" : undefined}>
                          {row.isApproved === "1" ? "Approved" : row.isApproved === "2" ? "Rejected" : "Pending"}
                        </Badge>
                      </td>
                      <td className="text-end">{money(row.pendingBalance)}</td>
                    </>
                  )}
                  <td>
                    {row.createdAt
                      ? new Date(row.createdAt).toLocaleString("en-GB", {
                          timeZone: "Asia/Kolkata", day: "2-digit", month: "short",
                          year: "numeric", hour: "2-digit", minute: "2-digit",
                        })
                      : "-"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>

        {staffRows?.totalPages > 1 && (
          <TablePagination
            currentPage={staffRows.page}
            totalPages={staffRows.totalPages}
            onPageChange={(page) => setStaffPage(page)}
          />
        )}
      </Card>

        </>
      )}


      {/* ---------------- Notify these users ---------------- */}
      <Modal show={Boolean(push)} onHide={() => setPush(null)} centered>
        <Modal.Header closeButton>
          <Modal.Title className="h5">{pushCopy.title}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Label className="fw-semibold small mb-1">Who to reach</Form.Label>
          <Form.Select
            className="mb-3"
            value={pushWindowOption.key}
            onChange={(e) => setPushWindow(e.target.value)}
          >
            {pushCopy.windows.map((w) => (
              <option key={w.key} value={w.key}>{w.label}</option>
            ))}
          </Form.Select>

          {pushReach ? (
            <div className="alert alert-secondary py-2 small mb-3">
              <strong>{nf.format(pushReach.matchingUsers)}</strong> users match. Of
              those, <strong>{nf.format(pushReach.reachableDevices)}</strong> can
              actually receive a notification.
              <div className="text-muted mt-1">
                The rest have notifications switched off or never granted
                permission. {pushCopy.note} This is independent of the period
                selected above.
                {pushWindowOption.minAgeMinutes > 0 && (
                  <div className="mt-1">
                    Anyone from the last {pushWindowOption.minAgeMinutes} minutes
                    is held back — they may still be on the payment page.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-muted small mb-3">
              <Spinner animation="border" size="sm" className="me-2" />
              Working out how many people this reaches...
            </div>
          )}

          <Form.Label className="fw-semibold small mb-1">Title</Form.Label>
          <Form.Control
            className="mb-3"
            maxLength={65}
            placeholder="Short — this is the headline on the lock screen"
            value={pushForm.title}
            onChange={(e) => setPushForm((f) => ({ ...f, title: e.target.value }))}
          />

          <Form.Label className="fw-semibold small mb-1">Message</Form.Label>
          <Form.Control
            as="textarea"
            rows={3}
            maxLength={200}
            placeholder="What do you want them to do?"
            value={pushForm.body}
            onChange={(e) => setPushForm((f) => ({ ...f, body: e.target.value }))}
          />
          <div className="text-muted small mt-1">
            {pushForm.body.length}/200 characters. Android trims long messages on
            the lock screen.
          </div>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setPush(null)} disabled={isSendingPush}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={sendPush}
            disabled={isSendingPush || !pushForm.title.trim() || !pushForm.body.trim()}
          >
            {isSendingPush ? "Sending..." : "Send notification"}
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default AppReportsPage;
