import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { Badge, Button, Card, Col, Container, Form, Row, Spinner, Table } from "react-bootstrap";
import Notiflix from "notiflix";
import { PageHeading } from "@/widgets";
import apiHelper from "@/helper/apiHelper";
import TablePagination from "@/components/TablePagination";
import AppBadge from "@/components/AppBadge";
import LanguageBadge from "@/components/LanguageBadge";

const PERIODS = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "custom", label: "Custom" },
];

// Which users the list shows. These are the server's own segment names; the
// labels are what the marketing team calls them.
const SEGMENTS = [
  { key: "joined", label: "Signed up" },
  { key: "verified", label: "Verified" },
  { key: "deposited", label: "Deposited" },
  { key: "calling", label: "Made a call" },
  { key: "free", label: "Free coins only" },
];

// The server reports in IST, so the default dates must be the admin's IST day
// rather than the browser's UTC one — otherwise "today" is wrong before 05:30.
const istTodayISO = () => {
  const now = new Date();
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  return ist.toISOString().slice(0, 10);
};

const nf = new Intl.NumberFormat("en-IN");
const USER_LIMIT = 25;

// The languages present in live data, newest counts at the time of writing:
// Tamil 226,972 · English 43,334 · Hindi 33,650 · Kannada 28,452 ·
// Malayalam 25,258 · Telugu 8,535, plus a long tail. Listed explicitly rather
// than derived from the rows on screen, so the dropdown is complete before
// anything is fetched and does not change as you page.
const LANGUAGES = [
  "Tamil", "English", "Hindi", "Kannada", "Malayalam", "Telugu",
  "Bengali", "Marathi", "Gujarati", "Punjabi",
];

// 75,405 users have never picked one, and they are worth being able to isolate.
const NO_LANGUAGE = "__none__";

// The endpoint's maximum page size, and the ceiling the CSV export already uses.
const SCAN_LIMIT = 100;
const SCAN_MAX_PAGES = 50;

const AcquisitionReportPage = () => {
  const router = useRouter();
  const [period, setPeriod] = useState("today");
  const [from, setFrom] = useState(istTodayISO());
  const [to, setTo] = useState(istTodayISO());
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // The user list below the summary. "all" is a real value the server accepts,
  // not a client-side merge of the per-app lists.
  const [listApp, setListApp] = useState("all");
  const [segment, setSegment] = useState("joined");
  // "" = off. While it is off the server paginates as before; choosing a
  // language is what switches this list into client-side mode.
  const [languageFilter, setLanguageFilter] = useState("");
  const [scannedUsers, setScannedUsers] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [scanTruncated, setScanTruncated] = useState(false);
  const [users, setUsers] = useState([]);
  console.log("🚀 ~ file: index.jsx:49 ~ AcquisitionReportPage ~ users:", users)
  const [userTotal, setUserTotal] = useState(0);
  const [userPage, setUserPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isLoadingUsers, setIsLoadingUsers] = useState(false);

  // Typing shouldn't fire a query per keystroke against a 400k-row collection.
  useEffect(() => {
    const t = setTimeout(() => { setUserPage(1); setDebouncedSearch(search); }, 400);
    return () => clearTimeout(t);
  }, [search]);

  const periodParams = useMemo(() => {
    const p = new URLSearchParams({ period });
    if (period === "custom") {
      p.set("from", from);
      if (to) p.set("to", to);
    }
    return p;
  }, [period, from, to]);

  const loadSummary = useCallback(async () => {
    setIsLoading(true);
    try {
      const resp = await apiHelper.getRequest(`app-report/acquisition?${periodParams.toString()}`);
      if (resp?.status) setData(resp.data);
      else Notiflix.Notify.failure(resp?.message || "Failed to load the report");
    } finally {
      setIsLoading(false);
    }
  }, [periodParams]);

  /**
   * Walk the server's pages for the CURRENT selection and return every row.
   *
   * The endpoint filters by app, segment, period and search, but not by
   * language — so language is the one filter that has to be applied here. That
   * means having the whole set in hand, not one page of it.
   *
   * Bounded at SCAN_MAX_PAGES so a wide period cannot turn into hundreds of
   * round trips; the caller surfaces the cut-off rather than silently showing a
   * partial list.
   */
  const scanAllUsers = useCallback(async () => {
    const p = new URLSearchParams(periodParams);
    p.set("appName", listApp);
    p.set("segment", segment);
    p.set("limit", String(SCAN_LIMIT));
    if (debouncedSearch.trim()) p.set("search", debouncedSearch.trim());

    const collected = [];
    let truncated = false;

    for (let page = 1; page <= SCAN_MAX_PAGES; page += 1) {
      p.set("page", String(page));
      // eslint-disable-next-line no-await-in-loop
      const resp = await apiHelper.getRequest(`app-report/users?${p.toString()}`);
      const batch = resp?.data || [];
      collected.push(...batch);
      if (batch.length < SCAN_LIMIT) break;
      if (page === SCAN_MAX_PAGES) truncated = true;
    }

    return { collected, truncated };
  }, [periodParams, listApp, segment, debouncedSearch]);

  const loadUsers = useCallback(async () => {
    setIsLoadingUsers(true);
    try {
      const p = new URLSearchParams(periodParams);
      p.set("appName", listApp);
      p.set("segment", segment);
      p.set("page", String(userPage));
      p.set("limit", String(USER_LIMIT));
      if (debouncedSearch.trim()) p.set("search", debouncedSearch.trim());

      const resp = await apiHelper.getRequest(`app-report/users?${p.toString()}`);
      if (resp?.status) {
        setUsers(resp.data || []);
        setUserTotal(resp.pagination?.total ?? resp.total ?? (resp.data || []).length);
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to load users");
        setUsers([]);
        setUserTotal(0);
      }
    } finally {
      setIsLoadingUsers(false);
    }
  }, [periodParams, listApp, segment, userPage, debouncedSearch]);

  const isFiltering = Boolean(languageFilter);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  // Server pagination stays in charge unless a language is chosen.
  useEffect(() => { if (!languageFilter) loadUsers(); }, [loadUsers, languageFilter]);

  // One scan per selection, not per language: switching between languages
  // re-filters what is already in memory instead of fetching again.
  useEffect(() => {
    if (!languageFilter) {
      setScannedUsers([]);
      setScanTruncated(false);
      return;
    }
    let cancelled = false;
    setIsScanning(true);
    scanAllUsers()
      .then(({ collected, truncated }) => {
        if (cancelled) return;
        setScannedUsers(collected);
        setScanTruncated(truncated);
      })
      .catch(() => {
        if (!cancelled) setScannedUsers([]);
      })
      .finally(() => { if (!cancelled) setIsScanning(false); });
    return () => { cancelled = true; };
    // Deliberately keyed on `isFiltering`, not `languageFilter`: scanAllUsers
    // does not depend on the language, so switching Tamil -> English re-filters
    // what is already here instead of refetching the whole set.
  }, [scanAllUsers, isFiltering]);

  // Changing what is being listed restarts at page 1, otherwise page 7 of the
  // old filter is requested against a result set that may not have 7 pages.
  useEffect(() => { setUserPage(1); }, [listApp, segment, period, from, to]);

  const rows = data?.rows || [];
  const totals = data?.totals;
  const matchesLanguage = useCallback((u) => {
    if (!languageFilter) return true;
    const lang = String(u?.language || "").trim();
    if (languageFilter === NO_LANGUAGE) return !lang;
    return lang.toLowerCase() === languageFilter.toLowerCase();
  }, [languageFilter]);

  const filteredUsers = useMemo(
    () => (isFiltering ? scannedUsers.filter(matchesLanguage) : users),
    [isFiltering, scannedUsers, matchesLanguage, users],
  );

  // While filtering, the server's total counts every language, so the real
  // figure is the length of what survived the filter.
  const effectiveTotal = isFiltering ? filteredUsers.length : userTotal;
  const totalUserPages = Math.max(1, Math.ceil(effectiveTotal / USER_LIMIT));

  // The server already returns one page; only the client-side path has to slice.
  const visibleUsers = useMemo(() => {
    if (!isFiltering) return filteredUsers;
    const safePage = Math.min(userPage, totalUserPages);
    const start = (safePage - 1) * USER_LIMIT;
    return filteredUsers.slice(start, start + USER_LIMIT);
  }, [isFiltering, filteredUsers, userPage, totalUserPages]);

  // The page number survives in the URL, so narrowing to two pages while on
  // page nine would otherwise show an empty table with no explanation.
  useEffect(() => {
    if (userPage > totalUserPages) setUserPage(totalUserPages);
  }, [userPage, totalUserPages, setUserPage]);
  const appLabel = listApp === "all"
    ? "All apps"
    : rows.find((r) => r.appName === listApp)?.label || listApp;

  const showApp = (appName, seg = "joined") => {
    setListApp(appName);
    setSegment(seg);
    setUserPage(1);
    if (typeof document !== "undefined") {
      document.getElementById("user-details")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const exportCsv = () => {
    const header = ["App", "Signups", "Verified", "Verified %", "Total users", "Total verified"];
    const body = rows.map((r) => [r.label, r.signups, r.verified, r.verifiedRate, r.totalUsers, r.totalVerified]);
    const csv = [header, ...body].map((l) => l.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `acquisition-${data?.range?.label || "report"}.csv`.replace(/\s+/g, "-").toLowerCase();
    a.click();
    URL.revokeObjectURL(url);
  };

  // Exports the users currently being listed, not just the visible page.
  const exportUsers = async () => {
    // Reuses the same scan the language filter uses, so the file always matches
    // what is on screen — including the language, which the server cannot filter.
    const { collected: all } = isFiltering && scannedUsers.length
      ? { collected: scannedUsers }
      : await scanAllUsers();
    const collected = all.filter(matchesLanguage);

    if (!collected.length) {
      Notiflix.Notify.warning("Nothing to export");
      return;
    }
    const header = ["Name", "App", "Language", "Member ID", "Phone", "Email", "Joined", "Verified", "Coin balance", "Deposited in period"];
    const body = collected.map((u) => [
      `"${(u.name || "").replace(/"/g, "'")}"`,
      u.appLabel || "",
      u.language || "",
      u.memberID || "",
      u.phone || "",
      u.email || "",
      u.createdAt ? new Date(u.createdAt).toISOString() : "",
      u.isVerified ? "Yes" : "No",
      u.coinBalance || 0,
      u.depositAmountInPeriod || 0,
    ]);
    const csv = [header, ...body].map((l) => l.join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    const langPart = languageFilter
      ? `-${languageFilter === NO_LANGUAGE ? "no-language" : languageFilter}`
      : "";
    a.download = `users-${appLabel}${langPart}-${segment}-${data?.range?.label || ""}.csv`
      .replace(/\s+/g, "-").toLowerCase();
    a.click();
    URL.revokeObjectURL(url);
    Notiflix.Notify.success(`Exported ${collected.length} users`);
  };

  return (
    <Container fluid className="p-6">
      <div className="go_back d-flex align-items-center mb-4">
        <i
          className="nav-icon fe fe-arrow-left-circle me-3 text-white fs-3"
          style={{ cursor: "pointer" }}
          onClick={() => router.back()}
        />
        <PageHeading heading="User Acquisition Report" />
      </div>

      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3 align-items-end">
            <Col md={5}>
              <Form.Label className="fw-bold small mb-1">Period</Form.Label>
              <div className="d-flex flex-wrap gap-2">
                {PERIODS.map((p) => (
                  <Button
                    key={p.key}
                    size="sm"
                    variant={period === p.key ? "primary" : "outline-primary"}
                    onClick={() => setPeriod(p.key)}
                  >
                    {p.label}
                  </Button>
                ))}
              </div>
            </Col>

            {period === "custom" && (
              <>
                <Col md={3}>
                  <Form.Label className="fw-bold small mb-1">From</Form.Label>
                  <Form.Control type="date" value={from} max={to || undefined}
                    onChange={(e) => setFrom(e.target.value)} />
                </Col>
                <Col md={3}>
                  <Form.Label className="fw-bold small mb-1">To (inclusive)</Form.Label>
                  <Form.Control type="date" value={to} min={from || undefined}
                    onChange={(e) => setTo(e.target.value)} />
                </Col>
              </>
            )}

            <Col md="auto">
              <Button variant="outline-secondary" onClick={() => { loadSummary(); loadUsers(); }} disabled={isLoading}>
                {isLoading ? <Spinner animation="border" size="sm" /> : "Refresh"}
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {totals && (
        <Row className="g-3 mb-4">
          {[
            { label: "Sign-ups", value: totals.signups, hint: data.range.label },
            { label: "Verified", value: totals.verified, hint: `${totals.verifiedRate}% of sign-ups` },
            { label: "All users to date", value: totals.totalUsers, hint: "Every app, all time" },
            { label: "Verified to date", value: totals.totalVerified, hint: "Every app, all time" },
          ].map((c) => (
            <Col key={c.label} sm={6} xl={3}>
              <Card className="shadow-sm h-100">
                <Card.Body>
                  <div className="text-muted small">{c.label}</div>
                  <div className="fs-3 fw-bold">{nf.format(c.value)}</div>
                  <div className="text-muted small">{c.hint}</div>
                </Card.Body>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Card className="shadow-sm mb-4">
        <Card.Header className="d-flex justify-content-between align-items-center">
          <span className="fw-bold">
            By app{data?.range?.label ? ` — ${data.range.label}` : ""}
          </span>
          <Button size="sm" variant="outline-secondary" onClick={exportCsv} disabled={!rows.length}>
            Export CSV
          </Button>
        </Card.Header>
        <Card.Body className="p-0">
          <Table responsive hover className="align-middle mb-0">
            <thead className="bg-light">
              <tr>
                <th className="px-4 py-3">App</th>
                <th className="py-3 text-end">Sign-ups</th>
                <th className="py-3 text-end">Verified</th>
                <th className="py-3 text-end">Verified %</th>
                <th className="py-3 text-end px-4">All users to date</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan="5" className="text-center py-5 text-muted">Loading...</td></tr>
              ) : !rows.length ? (
                <tr><td colSpan="5" className="text-center py-5 text-muted">No data for this period.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.appName}>
                    <td className="px-4 fw-semibold text-white">{r.label}</td>
                    <td className="text-end fw-bold">
                      {r.signups ? (
                        <Button variant="link" className="p-0 fw-bold text-decoration-none"
                          onClick={() => showApp(r.appName, "joined")}>
                          {nf.format(r.signups)}
                        </Button>
                      ) : nf.format(r.signups)}
                    </td>
                    <td className="text-end">
                      {r.verified ? (
                        <Button variant="link" className="p-0 text-decoration-none"
                          onClick={() => showApp(r.appName, "verified")}>
                          {nf.format(r.verified)}
                        </Button>
                      ) : nf.format(r.verified)}
                    </td>
                    <td className="text-end">
                      <Badge bg={r.verifiedRate >= 80 ? "success" : r.verifiedRate >= 60 ? "warning" : "danger"}>
                        {r.verifiedRate}%
                      </Badge>
                    </td>
                    <td className="text-end px-4 text-muted">{nf.format(r.totalUsers)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>
      </Card>

      <Card className="shadow-sm" id="user-details">
        <Card.Header>
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <span className="fw-bold">
              User details — {appLabel}
              <span className="text-muted fw-normal ms-2">
                {nf.format(effectiveTotal)} user{effectiveTotal === 1 ? "" : "s"}
              </span>
            </span>
            <Button size="sm" variant="outline-secondary" onClick={exportUsers} disabled={!visibleUsers.length}>
              Export users
            </Button>
          </div>

          {isFiltering && scanTruncated && (
            <div className="alert alert-warning py-2 small mt-2 mb-0">
              This period has more than {nf.format(SCAN_LIMIT * SCAN_MAX_PAGES)} users,
              which is as many as the language filter can read. The list below covers
              the most recent {nf.format(SCAN_LIMIT * SCAN_MAX_PAGES)} only — narrow
              the period or pick a single app for a complete answer.
            </div>
          )}

          <Row className="g-2 mt-2">
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">App</Form.Label>
              <Form.Select size="sm" value={listApp} onChange={(e) => setListApp(e.target.value)}>
                <option value="all">All apps</option>
                {rows.map((r) => (
                  <option key={r.appName} value={r.appName}>{r.label}</option>
                ))}
              </Form.Select>
            </Col>
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">Showing</Form.Label>
              <Form.Select size="sm" value={segment} onChange={(e) => setSegment(e.target.value)}>
                {SEGMENTS.map((sg) => (
                  <option key={sg.key} value={sg.key}>{sg.label}</option>
                ))}
              </Form.Select>
            </Col>
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">Language</Form.Label>
              <Form.Select
                size="sm"
                value={languageFilter}
                onChange={(e) => { setLanguageFilter(e.target.value); setUserPage(1); }}
              >
                <option value="">All languages</option>
                {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                <option value={NO_LANGUAGE}>No language set</option>
              </Form.Select>
            </Col>
            <Col md={3}>
              <Form.Label className="small text-muted mb-1">Search</Form.Label>
              <Form.Control
                size="sm"
                placeholder="Name, phone or member ID"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table responsive hover className="align-middle mb-0">
            <thead className="bg-light">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="py-3">Name</th>
                <th className="py-3">Phone</th>
                <th className="py-3">App</th>
                <th className="py-3">Language</th>
                <th className="py-3">Member ID</th>
                {/* <th className="py-3">Email</th> */}
                <th className="py-3">Joined</th>
                <th className="py-3 text-center">Verified</th>
                <th className="py-3 text-end">Coins</th>
                <th className="py-3 text-end px-4">Deposited</th>
              </tr>
            </thead>
            <tbody>
              {isLoadingUsers || isScanning ? (
                <tr><td colSpan="11" className="text-center py-5 text-muted">
                  {isScanning ? "Filtering by language..." : "Loading..."}
                </td></tr>
              ) : !visibleUsers.length ? (
                <tr><td colSpan="11" className="text-center py-5 text-muted">No users match this selection.</td></tr>
              ) : (
                visibleUsers.map((u, i) => (
                  <tr key={u._id}>
                    <td className="px-4 text-muted">{(userPage - 1) * USER_LIMIT + i + 1}</td>
                    <td className="fw-semibold text-white">{u.name || "—"}</td>
                    <td>{u.phone || "—"}</td>
                    <td>
                      <AppBadge appName={u.appName} label={u.appLabel} />
                    </td>
                    <td>
                      <LanguageBadge language={u.language} />
                    </td>
                    <td className="text-muted small">{u.memberID || "—"}</td>
                    {/* <td className="text-muted small">{u.email || "—"}</td> */}
                    <td className="small">{u.createdAt ? new Date(u.createdAt).toLocaleString() : "—"}</td>
                    <td className="text-center">
                      <Badge bg={u.isVerified ? "success" : "secondary"}>
                        {u.isVerified ? "Yes" : "No"}
                      </Badge>
                    </td>
                    <td className="text-end">{nf.format(u.coinBalance || 0)}</td>
                    <td className="text-end px-4">
                      {u.depositAmountInPeriod
                        ? `Rs ${nf.format(u.depositAmountInPeriod)}`
                        : <span className="text-muted">—</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePagination
          currentPage={userPage}
          totalPages={totalUserPages}
          onPageChange={setUserPage}
        />
      </Card>

      <div className="text-muted small mt-3">
        Click a sign-up or verified number above to filter the list to that app.{" "}
        <strong>Sign-ups, not installs.</strong> The backend sees a user when they
        first request an OTP, not when they install from the Play Store — someone
        who installs and never starts sign-up does not appear here. Expect these
        numbers to run below Play Console installs; the gap is your
        install-to-signup drop-off. Dates and periods are IST.
      </div>
    </Container>
  );
};

export default AcquisitionReportPage;
