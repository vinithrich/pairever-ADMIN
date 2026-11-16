import { PageHeading } from "@/widgets";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Col,
  Row,
  Container,
  Form,
  Card,
  Table,
  Modal,
  Button,
} from "react-bootstrap";
import { useDispatch } from "react-redux";
import apiHelper from "@/helper/apiHelper";
import TablePagination from "@/components/TablePagination";
import SortableHeader from "@/components/SortableHeader";
import useUrlListState from "@/hooks/useUrlListState";
import * as XLSX from "xlsx";
import { sortRows } from "@/helper/tableSort";

import Notiflix from "notiflix";
import {
  ConvertStaffToUserApi,
  DeleteStaffApi,
  GetStaffListApi,
  SendStaffWarningPushApi,
} from "@/helper/Redux/ReduxThunk/Homepage";

const formatAmount = (value) => (Number(value) || 0).toFixed(2);

/**
 * Date-range shortcuts for the Joined filter.
 *
 * The server reads these dates as IST calendar days, so they are built from the
 * admin's IST date rather than the browser's UTC one — otherwise "today" is
 * yesterday for anyone looking before 05:30.
 */
const istDate = (offsetDays = 0) => {
  const now = new Date();
  const ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
  ist.setDate(ist.getDate() + offsetDays);
  return ist.toISOString().slice(0, 10);
};

// Offsets only — the field names are supplied by whichever row renders them, so
// the same four presets drive both the Joined and the Approved ranges.
//
// Rolling windows, not calendar week/month: "the last 7 days" is the question
// being asked of a date, and it does not collapse to a single day each Monday
// the way a calendar week does.
const DATE_PRESETS = [
  { key: "today", label: "Today", from: 0, to: 0 },
  { key: "yesterday", label: "Yesterday", from: -1, to: -1 },
  { key: "week", label: "Last 7 days", from: -6, to: 0 },
  { key: "month", label: "Last 30 days", from: -29, to: 0 },
];

const presetRange = (preset, fromKey, toKey) => ({
  [fromKey]: istDate(preset.from),
  [toKey]: istDate(preset.to),
});

const nf = new Intl.NumberFormat("en-IN");

// Where this staff signed up.
//
// Every record written before the website form existed has no registrationSource at
// all, and all of those came from the app — so a missing value reads as "app" rather
// than "unknown". That keeps 12,620 historical rows truthful without a migration.
const SOURCE_LABELS = {
  app: { label: "App", variant: "bg-secondary" },
  website: { label: "Website", variant: "bg-info" },
};
const sourceOf = (staff) => SOURCE_LABELS[staff?.registrationSource] || SOURCE_LABELS.app;

// Every filter at its "no filter" value, plus the page and search. This is also
// the shape held in the URL: anything at its default here is left out of the
// address bar, and anything else is restored when you come back to the page.
const EMPTY_FILTERS = {
  page: 1,
  search: "",
  isApproved: "all",
  status: "all",
  isVerified: "all",
  isChatEnabled: "all",
  language: "all",
  city: "all",
  callType: "all",
  fromDate: "",
  toDate: "",
  approvedFrom: "",
  approvedTo: "",
  minEarnings: "",
  maxEarnings: "",
  sortBy: "createdAt",
  order: "desc",
};

const ManageInvoice = () => {
  const router = useRouter();
  const dispatch = useDispatch();

  const [userList, setUserList] = useState([]);
  // Page, search and every filter live in the URL, so opening a staff member and
  // pressing Back returns to the same filtered page instead of an unfiltered
  // page 1.
  const [view, setView] = useUrlListState(EMPTY_FILTERS);
  const currentPage = view.page;
  // The input is local and immediate; only the debounced value reaches the URL,
  // so typing does not push a query string per keystroke.
  const [searchQuery, setSearchQuery] = useState(view.search);
  const [filterOptions, setFilterOptions] = useState(null);
  const [totalStaff, setTotalStaff] = useState(0);
  const [leadsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [isExporting, setIsExporting] = useState(false);
  const [deletingStaffId, setDeletingStaffId] = useState("");
  const [selectedStaff, setSelectedStaff] = useState(null);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [convertStaff, setConvertStaff] = useState(null);
  const [convertPreview, setConvertPreview] = useState(null);
  const [showConvertModal, setShowConvertModal] = useState(false);
  const [isConvertDryRunLoading, setIsConvertDryRunLoading] = useState(false);
  const [isConvertingStaff, setIsConvertingStaff] = useState(false);
  const [isSendingNotification, setIsSendingNotification] = useState(false);
  const [notificationForm, setNotificationForm] = useState({
    title: "",
    body: "",
  });
  const [sortConfig, setSortConfig] = useState({
    key: "createdAt",
    direction: "desc",
  });

  const handleGoBack = () => router.back();


  useEffect(() => {
    const timer = setTimeout(() => {
      const next = searchQuery.trim();
      // Comparing against what is already stored means the mount run is a no-op,
      // so a restored page is not reset to 1 the moment the page loads.
      setView((previous) =>
        previous.search === next ? previous : { search: next, page: 1 }
      );
    }, 400);
    return () => clearTimeout(timer);
  }, [searchQuery, setView]);

  /**
   * Download every staff matching the CURRENT filters as .xlsx.
   *
   * Pages through the list rather than asking for one huge response — the same
   * approach the withdraw report uses. The export deliberately follows whatever
   * is filtered on screen, so "what you see is what you get": narrowing to one
   * language and a date range exports exactly that.
   */
  const handleDownloadExcel = async () => {
    setIsExporting(true);
    try {
      const EXPORT_LIMIT = 500;
      const baseParams = Object.fromEntries(
        Object.entries(view).filter(([key, value]) =>
          key !== "page" && value !== "" && value !== "all"
        )
      );

      const records = [];
      let page = 1;
      let pages = 1;

      do {
        // eslint-disable-next-line no-await-in-loop
        const resp = await new Promise((resolve) => {
          dispatch(
            GetStaffListApi({ ...baseParams, page, limit: EXPORT_LIMIT }, resolve)
          );
        });
        if (!resp?.status) {
          throw new Error(resp?.message || "Could not read the staff list");
        }
        records.push(...(resp.data || []));
        pages = Math.max(1, Number(resp.pagination?.totalPages) || 1);
        page += 1;
      } while (page <= pages);

      if (!records.length) {
        Notiflix.Notify.info("No staff match the current filters");
        return;
      }

      const approvalLabel = (value) =>
        value === "1" ? "Approved" : value === "2" ? "Rejected" : "Pending";

      const rows = records.map((staff, index) => ({
        "S.No": index + 1,
        "Member ID": staff.memberID || "-",
        Name: staff.name || "-",
        Phone: staff.phone || "-",
        Language: staff.Language || "-",
        City: staff.city || "-",
        Approval: approvalLabel(staff.isApproved),
        Verified: staff.isVerified ? "Yes" : "No",
        Status: staff.isOnline ? (staff.isBusy ? "Busy" : "Online") : "Offline",
        "Call Type": staff.callType || "-",
        "Chat Enabled": staff.isChatEnabled ? "Yes" : "No",
        // Numbers, not strings, so Excel can sum and sort them.
        "Staff Earned": Number(staff.staffEarned) || 0,
        "Pending Balance": Number(staff.pendingBalance) || 0,
        "Total Earnings": Number(staff.totalEarnings) || 0,
        DOB: staff.dob || "-",
        "Registered Via": sourceOf(staff).label,
        Joined: staff.createdAt ? new Date(staff.createdAt).toLocaleString("en-IN") : "-",
        Approved: staff.approvedAt ? new Date(staff.approvedAt).toLocaleString("en-IN") : "-",
        "Last Updated": staff.updatedAt ? new Date(staff.updatedAt).toLocaleString("en-IN") : "-",
        "Last Call": staff.lastCallAt ? new Date(staff.lastCallAt).toLocaleString("en-IN") : "-",
      }));

      const worksheet = XLSX.utils.json_to_sheet(rows);
      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Staff Report");
      const stamp =
        view.fromDate || view.toDate
          ? `${view.fromDate || "start"}_to_${view.toDate || "today"}`
          : new Date().toISOString().slice(0, 10);
      XLSX.writeFile(workbook, `staff-report-${stamp}.xlsx`);
      Notiflix.Notify.success(`Exported ${records.length} staff`);
    } catch (error) {
      Notiflix.Notify.failure(error?.message || "Failed to export staff");
    } finally {
      setIsExporting(false);
    }
  };

  const GetStaffDetails = useCallback(async () => {
    const queryParams = {
      limit: leadsPerPage,
      // "all" and "" mean "do not filter", so they are never sent. `page` and
      // `search` are part of this object too and pass through as-is.
      ...Object.fromEntries(
        Object.entries(view).filter(([, value]) => value !== "" && value !== "all")
      ),
    };

    await dispatch(
      GetStaffListApi(queryParams, (resp) => {
        if (resp?.status) {
          setUserList(resp.data || []);
          setTotalPages(resp.pagination?.totalPages || 1);
          setTotalStaff(resp.pagination?.total || 0);
        } else {
          setUserList([]);
          setTotalPages(1);
          setTotalStaff(0);
          Notiflix.Notify.failure(resp?.message || "Failed to fetch users");
        }
      })
    );
  }, [dispatch, leadsPerPage, view]);

  useEffect(() => {
    GetStaffDetails();
  }, [GetStaffDetails]);

  // Dropdown values come from the data, so the list can never offer a language or
  // city that matches nothing.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const resp = await apiHelper.getRequest("getStaffFilterOptions");
      if (!cancelled && resp?.status) setFilterOptions(resp.data);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSearch = (e) => {
    // The debounce above moves this into the URL and resets the page.
    setSearchQuery(e.target.value);
  };

  // One update, so the filter change and the page reset reach the URL together.
  const setFilter = (key, value) => setView({ [key]: value, page: 1 });

  const clearFilters = () => {
    setSearchQuery("");
    setView({ ...EMPTY_FILTERS });
  };

  const activeFilterCount =
    Object.entries(view).filter(
      ([key, value]) =>
        !["sortBy", "order", "page", "search"].includes(key) &&
        value !== "" &&
        value !== "all"
    ).length + (searchQuery.trim() ? 1 : 0);

  const paginate = (page) => {
    if (page < 1 || page > totalPages || page === currentPage) {
      return;
    }

    setView({ page });
  };

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction:
        prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleDeleteStaff = useCallback(
    async (staffId) => {
      if (!staffId || deletingStaffId) {
        return;
      }

      const isConfirmed = window.confirm(
        "Are you sure you want to delete this staff member?"
      );

      if (!isConfirmed) {
        return;
      }

      setDeletingStaffId(staffId);

      try {
        const resp = await dispatch(DeleteStaffApi({ staffId }));

        if (resp?.status) {
          Notiflix.Notify.success(resp?.message || "Staff deleted successfully");

          if (userList.length === 1 && currentPage > 1) {
            setView((previous) => ({ page: previous.page - 1 }));
          } else {
            await GetStaffDetails();
          }
        } else {
          Notiflix.Notify.failure(resp?.message || "Failed to delete staff");
        }
      } finally {
        setDeletingStaffId("");
      }
    },
    [currentPage, deletingStaffId, dispatch, GetStaffDetails, setView, userList.length]
  );

  const openAuditReport = (staff) => {
    const identifier = staff?.memberID || staff?.phone || staff?._id;

    if (!identifier) {
      Notiflix.Notify.failure("Staff audit identifier not found");
      return;
    }

    router.push(`/staff-audit-report/${encodeURIComponent(identifier)}`);
  };

  const canConvertStaffToUser = (staff) =>
    staff?.isApproved === "0" && staff?.convertedToUser !== true;

  const openConvertModal = async (staff) => {
    if (!staff?._id) {
      Notiflix.Notify.failure("Valid staffId is required");
      return;
    }

    setConvertStaff(staff);
    setConvertPreview(null);
    setShowConvertModal(true);
    setIsConvertDryRunLoading(true);

    const resp = await dispatch(
      ConvertStaffToUserApi({
        staffId: staff._id,
        dryRun: true,
      })
    );

    if (resp?.status || resp?.success) {
      setConvertPreview(resp?.data || {});
    } else {
      Notiflix.Notify.failure(resp?.message || "Failed to prepare conversion");
      setShowConvertModal(false);
      setConvertStaff(null);
    }

    setIsConvertDryRunLoading(false);
  };

  const closeConvertModal = () => {
    if (isConvertDryRunLoading || isConvertingStaff) return;

    setShowConvertModal(false);
    setConvertStaff(null);
    setConvertPreview(null);
  };

  const handleConvertStaffToUser = async () => {
    if (!convertStaff?._id || isConvertingStaff) {
      return;
    }

    setIsConvertingStaff(true);

    const resp = await dispatch(
      ConvertStaffToUserApi({
        staffId: convertStaff._id,
        reason: "Wrongly registered in staff login",
      })
    );

    if (resp?.status || resp?.success) {
      Notiflix.Notify.success("Staff converted to user successfully");
      setShowConvertModal(false);
      setConvertStaff(null);
      setConvertPreview(null);

      if (userList.length === 1 && currentPage > 1) {
        setView((previous) => ({ page: previous.page - 1 }));
      } else {
        await GetStaffDetails();
      }
    } else {
      Notiflix.Notify.failure(resp?.message || "Failed to convert staff to user");
    }

    setIsConvertingStaff(false);
  };

  const openNotifyModal = (staff) => {
    setSelectedStaff(staff);
    setNotificationForm({
      title: "Reminder",
      body: "",
    });
    setShowNotifyModal(true);
  };

  const closeNotifyModal = (forceClose = false) => {
    if (isSendingNotification && !forceClose) return;

    setShowNotifyModal(false);
    setSelectedStaff(null);
    setNotificationForm({
      title: "",
      body: "",
    });
  };

  const handleNotificationChange = (e) => {
    const { name, value } = e.target;
    setNotificationForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSendNotification = async () => {
    const title = notificationForm.title.trim();
    const body = notificationForm.body.trim();

    if (!selectedStaff?._id) {
      Notiflix.Notify.failure("Please select a staff member");
      return;
    }

    if (!title || !body) {
      Notiflix.Notify.failure("Please enter notification title and message");
      return;
    }

    setIsSendingNotification(true);

    await dispatch(
      SendStaffWarningPushApi(
        {
          title,
          body,
          roleTarget: "staff",
          userId: selectedStaff._id,
          staffId: selectedStaff._id,
          targetUserId: selectedStaff._id,
          memberID: selectedStaff.memberID,
          screen: "staff_message",
        },
        (resp) => {
          const isSuccess = Boolean(resp?.success ?? resp?.status);

          if (isSuccess) {
            Notiflix.Notify.success(resp?.message || "Notification sent");
            setIsSendingNotification(false);
            closeNotifyModal(true);
          } else {
            Notiflix.Notify.failure(
              resp?.message || "Failed to send notification"
            );
            setIsSendingNotification(false);
          }
        }
      )
    );
  };

  const sortedUsers = useMemo(() => {
    const getValue = {
      serialNumber: (_, index) => (currentPage - 1) * leadsPerPage + index + 1,
      memberID: (user) => user.memberID || "",
      name: (user) => user.name || "",
      phone: (user) => user.phone || "",
      // Lower-cased so "hindi" and "Hindi" sort together rather than splitting
      // into two blocks — the same casing inconsistency the filter dropdown has.
      language: (user) => String(user.Language || "").toLowerCase(),
      dob: (user) => user.dob || "",
      staffEarned: (user) => user.staffEarned ?? 0,
      role: (user) => user.role || "",
      isApproved: (user) => user.isApproved || "",
      status: (user) => (user.isOnline ? "Online" : "Offline"),
      createdAt: (user) => user.createdAt || "",
      registrationSource: (user) => sourceOf(user).label,
    };

    return sortRows(
      userList.map((user, index) => ({ ...user, __index: index })),
      {
        ...sortConfig,
        getValue: (user) =>
          getValue[sortConfig.key]?.(user, user.__index) ?? "",
      }
    );
  }, [currentPage, leadsPerPage, sortConfig, userList]);

  return (
    <Container fluid className="p-6">

      <div className="go_back">
        <i
          className="nav-icon fe fe-arrow-left-circle me-2 text-white"
          onClick={handleGoBack}
        ></i>
        <PageHeading heading="Staff Management" />
      </div>


      <Card className="shadow-sm mb-4">
        <Card.Body>
          <Row className="g-3">
            <Col xs={12} md={6} lg={4}>
              <Form.Label className="fw-semibold small mb-1">Search</Form.Label>
              <Form.Control
                type="search"
                placeholder="Name / Phone / Member ID / Language"
                value={searchQuery}
                onChange={handleSearch}
              />
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Approval</Form.Label>
              <Form.Select
                value={view.isApproved}
                onChange={(e) => setFilter("isApproved", e.target.value)}
              >
                <option value="all">All</option>
                <option value="0">
                  Pending{filterOptions ? ` (${nf.format(filterOptions.approvals.pending)})` : ""}
                </option>
                <option value="1">
                  Approved{filterOptions ? ` (${nf.format(filterOptions.approvals.approved)})` : ""}
                </option>
                <option value="2">
                  Rejected{filterOptions ? ` (${nf.format(filterOptions.approvals.rejected)})` : ""}
                </option>
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Presence</Form.Label>
              <Form.Select
                value={view.status}
                onChange={(e) => setFilter("status", e.target.value)}
              >
                <option value="all">All</option>
                <option value="online">
                  Online{filterOptions ? ` (${nf.format(filterOptions.presence.online)})` : ""}
                </option>
                <option value="busy">
                  On a call{filterOptions ? ` (${nf.format(filterOptions.presence.busy)})` : ""}
                </option>
                <option value="offline">
                  Offline{filterOptions ? ` (${nf.format(filterOptions.presence.offline)})` : ""}
                </option>
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Verified</Form.Label>
              <Form.Select
                value={view.isVerified}
                onChange={(e) => setFilter("isVerified", e.target.value)}
              >
                <option value="all">All</option>
                <option value="true">Verified</option>
                <option value="false">Not verified</option>
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Chat</Form.Label>
              <Form.Select
                value={view.isChatEnabled}
                onChange={(e) => setFilter("isChatEnabled", e.target.value)}
              >
                <option value="all">All</option>
                <option value="true">Chat enabled</option>
                <option value="false">Chat disabled</option>
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Language</Form.Label>
              <Form.Select
                value={view.language}
                onChange={(e) => setFilter("language", e.target.value)}
              >
                <option value="all">All languages</option>
                {(filterOptions?.languages || []).map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">City</Form.Label>
              <Form.Select
                value={view.city}
                onChange={(e) => setFilter("city", e.target.value)}
              >
                <option value="all">All cities</option>
                {(filterOptions?.cities || []).map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Call type</Form.Label>
              <Form.Select
                value={view.callType}
                onChange={(e) => setFilter("callType", e.target.value)}
              >
                <option value="all">All call types</option>
                {(filterOptions?.callTypes || []).map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </Form.Select>
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Joined from</Form.Label>
              <Form.Control
                type="date"
                value={view.fromDate}
                max={view.toDate || undefined}
                onChange={(e) => setFilter("fromDate", e.target.value)}
              />
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Joined to</Form.Label>
              <Form.Control
                type="date"
                value={view.toDate}
                min={view.fromDate || undefined}
                onChange={(e) => setFilter("toDate", e.target.value)}
              />
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Approved from</Form.Label>
              <Form.Control
                type="date"
                value={view.approvedFrom}
                max={view.approvedTo || undefined}
                onChange={(e) => setFilter("approvedFrom", e.target.value)}
              />
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Approved to</Form.Label>
              <Form.Control
                type="date"
                value={view.approvedTo}
                min={view.approvedFrom || undefined}
                onChange={(e) => setFilter("approvedTo", e.target.value)}
              />
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Earned min</Form.Label>
              <Form.Control
                type="number"
                min="0"
                placeholder="0"
                value={view.minEarnings}
                onChange={(e) => setFilter("minEarnings", e.target.value)}
              />
            </Col>

            <Col xs={6} md={3} lg={2}>
              <Form.Label className="fw-semibold small mb-1">Earned max</Form.Label>
              <Form.Control
                type="number"
                min="0"
                placeholder="Any"
                value={view.maxEarnings}
                onChange={(e) => setFilter("maxEarnings", e.target.value)}
              />
            </Col>

            <Col xs={12} md={6} lg={4}>
              <Form.Label className="fw-semibold small mb-1">Sort by</Form.Label>
              <div className="d-flex gap-2">
                <Form.Select
                  value={view.sortBy}
                  onChange={(e) => setFilter("sortBy", e.target.value)}
                >
                  <option value="createdAt">Joined date</option>
                  <option value="approvedAt">Approved date</option>
                  <option value="earnings">Staff earned</option>
                  <option value="name">Name</option>
                  <option value="lastCall">Last call</option>
                  <option value="lastSeen">Last seen</option>
                </Form.Select>
                <Form.Select
                  style={{ maxWidth: 140 }}
                  value={view.order}
                  onChange={(e) => setFilter("order", e.target.value)}
                >
                  <option value="desc">High to low</option>
                  <option value="asc">Low to high</option>
                </Form.Select>
              </div>
            </Col>
          </Row>

          <div className="d-flex flex-wrap align-items-center gap-2 mt-3">
            <span className="text-muted small me-1">Joined:</span>
            {DATE_PRESETS.map((preset) => {
              const range = presetRange(preset, "fromDate", "toDate");
              const active =
                view.fromDate === range.fromDate && view.toDate === range.toDate;
              return (
                <Button
                  key={preset.key}
                  size="sm"
                  variant={active ? "primary" : "outline-primary"}
                  onClick={() =>
                    // Clicking the active preset again clears it, so there is a
                    // way back to "any date" without reaching for Clear filters.
                    setView(active ? { fromDate: "", toDate: "", page: 1 } : { ...range, page: 1 })
                  }
                >
                  {preset.label}
                </Button>
              );
            })}
            <span className="text-muted small ms-1">
              or pick your own dates in Joined from / to above
            </span>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
            <span className="text-muted small me-1">Approved:</span>
            {DATE_PRESETS.map((preset) => {
              const range = presetRange(preset, "approvedFrom", "approvedTo");
              const active =
                view.approvedFrom === range.approvedFrom &&
                view.approvedTo === range.approvedTo;
              return (
                <Button
                  key={preset.key}
                  size="sm"
                  variant={active ? "primary" : "outline-primary"}
                  onClick={() =>
                    setView(
                      active
                        ? { approvedFrom: "", approvedTo: "", page: 1 }
                        : { ...range, page: 1 }
                    )
                  }
                >
                  {preset.label}
                </Button>
              );
            })}
            <span className="text-muted small ms-1">
              or pick your own dates in Approved from / to above
            </span>
          </div>

          {(view.approvedFrom || view.approvedTo) && (
            <div className="text-muted small mt-2">
              Approval dates are recorded from the day this feature went live.
              Staff approved before then have no date and match no range, so they
              are not counted here.
            </div>
          )}

          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-3">
            <div className="text-muted small">
              {nf.format(totalStaff)} staff match
              {activeFilterCount > 0 && ` · ${activeFilterCount} filter${activeFilterCount > 1 ? "s" : ""} applied`}
            </div>
            <div className="d-flex gap-2">
              <Button
                variant="outline-success"
                size="sm"
                onClick={handleDownloadExcel}
                disabled={isExporting || totalStaff === 0}
                title="Downloads every staff matching the filters above, not just this page"
              >
                {isExporting ? "Preparing Excel..." : "Download Excel"}
              </Button>
              <Button
                variant="outline-secondary"
                size="sm"
                onClick={clearFilters}
                disabled={activeFilterCount === 0}
              >
                Clear filters
              </Button>
            </div>
          </div>
        </Card.Body>
      </Card>


      <Row className="mt-6">
        <Col md={12}>
          <Card>
            <Table responsive className="text-nowrap mb-0">
              <thead className="table-light">
                <tr>
                  <th><SortableHeader label="S.No" sortKey="serialNumber" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="memberID" sortKey="memberID" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Name" sortKey="name" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Phone" sortKey="phone" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Language" sortKey="language" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="DOB" sortKey="dob" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Staff Earned" sortKey="staffEarned" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Role" sortKey="role" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="is Verified" sortKey="isApproved" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Status" sortKey="status" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Registered Via" sortKey="registrationSource" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Created At" sortKey="createdAt" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Registered Time" sortKey="createdAt" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {sortedUsers.length > 0 ? (
                  sortedUsers.map((user, i) => (
                    <tr key={user._id}>
                      <td>
                        {(currentPage - 1) * leadsPerPage + i + 1}
                      </td>
                      <td>{user.memberID || "-"}</td>
                      <td>
                        {user._id ? (
                          <Link
                            href={`/staff-management/${user._id}`}
                            className="text-decoration-none fw-semibold"
                          >
                            {user.name || "-"}
                          </Link>
                        ) : (
                          user.name || "-"
                        )}
                      </td>
                      <td>{user.phone || "-"}</td>
                      <td>{user.Language || "-"}</td>
                      <td>{user.dob || "-"}</td>
                      <td>{formatAmount(user.staffEarned)}</td>
                      <td>{user.role || "-"}</td>
                      <td>
                        {user.isApproved === "0" && (
                          <span className="badge bg-warning text-dark">Pending</span>
                        )}
                        {user.isApproved === "1" && (
                          <span className="badge bg-success">Approved</span>
                        )}
                        {user.isApproved === "2" && (
                          <span className="badge bg-danger">Rejected</span>
                        )}
                        {!["0", "1", "2"].includes(user.isApproved) && "-"}
                      </td>
                      <td>
                        {user.isOnline ? (
                          <span className="badge bg-success">Online</span>
                        ) : (
                          <span className="badge bg-secondary">Offline</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${sourceOf(user).variant}`}>
                          {sourceOf(user).label}
                        </span>
                      </td>
                      <td>
                        {user.createdAt
                          ? new Date(user.createdAt).toLocaleDateString()
                          : "-"}
                      </td>
                      <td>
                        {/* The time of day the same createdAt stamp carries. Shown
                            apart from the date because a run of signups within one
                            minute is the signal that matters here. */}
                        {user.createdAt
                          ? new Date(user.createdAt).toLocaleTimeString("en-IN", {
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                            })
                          : "-"}
                      </td>
                      <td>
                        <div className="d-flex gap-2">
                          <button
                            className="btn btn-sm btn-primary"
                            onClick={() => router.push(`/staff-management/${user._id}`)}
                          >
                            View
                          </button>
                          {/* <button
                            className="btn btn-sm btn-warning"
                            onClick={() => router.push(`/staff-management/${user._id}?mode=edit`)}
                          >
                            Edit
                          </button> */}
                          <button
                            className="btn btn-sm btn-secondary"
                            onClick={() => openAuditReport(user)}
                          >
                            Audit Report
                          </button>
                          {canConvertStaffToUser(user) ? (
                            <button
                              className="btn btn-sm btn-warning"
                              onClick={() => openConvertModal(user)}
                              disabled={isConvertingStaff}
                            >
                              Convert to User
                            </button>
                          ) : null}
                          {/* <button
                            className="btn btn-sm btn-info"
                            onClick={() => openNotifyModal(user)}
                          >
                            Notify
                          </button>*/}
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => handleDeleteStaff(user._id)}
                            disabled={deletingStaffId === user._id}
                          >
                            {deletingStaffId === user._id ? "Deleting..." : "Delete"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="14" className="text-center">
                      No Users Found
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>

            <TablePagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={paginate}
            />
          </Card>
        </Col>
      </Row>

      <Modal show={showNotifyModal} onHide={closeNotifyModal} centered>
        <Modal.Header closeButton={!isSendingNotification}>
          <Modal.Title>Send Staff Notification</Modal.Title>
        </Modal.Header>

        <Modal.Body>
          <p className="text-muted mb-3">
            Sending to: <b>{selectedStaff?.name || selectedStaff?.phone || "-"}</b>
          </p>

          <Form>
            <Form.Group className="mb-3">
              <Form.Label>Title</Form.Label>
              <Form.Control
                name="title"
                value={notificationForm.title}
                onChange={handleNotificationChange}
                disabled={isSendingNotification}
                placeholder="Notification title"
              />
            </Form.Group>

            <Form.Group>
              <Form.Label>Message</Form.Label>
              <Form.Control
                as="textarea"
                rows={4}
                name="body"
                value={notificationForm.body}
                onChange={handleNotificationChange}
                disabled={isSendingNotification}
                placeholder="Type message for this staff"
              />
            </Form.Group>
          </Form>
        </Modal.Body>

        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={closeNotifyModal}
            disabled={isSendingNotification}
          >
            Cancel
          </Button>
          <Button onClick={handleSendNotification} disabled={isSendingNotification}>
            {isSendingNotification ? "Sending..." : "Send Notification"}
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showConvertModal} onHide={closeConvertModal} centered>
        <Modal.Header closeButton={!isConvertDryRunLoading && !isConvertingStaff}>
          <Modal.Title>Convert Staff to User</Modal.Title>
        </Modal.Header>

        <Modal.Body>
          {isConvertDryRunLoading ? (
            <div className="py-4 text-center">
              Preparing conversion preview...
            </div>
          ) : (
            <>
              <p className="text-muted mb-3">
                After confirmation, this staff record will be deleted and a new
                user account will be created.
              </p>

              <Table bordered responsive className="mb-0">
                <tbody>
                  <tr>
                    <th>Staff Name</th>
                    <td>{convertStaff?.name || "-"}</td>
                  </tr>
                  <tr>
                    <th>Phone</th>
                    <td>{convertStaff?.phone || "-"}</td>
                  </tr>
                  <tr>
                    <th>Current Staff Member ID</th>
                    <td>{convertStaff?.memberID || "-"}</td>
                  </tr>
                  <tr>
                    <th>New User Member ID</th>
                    <td>{convertPreview?.user?.memberID || "-"}</td>
                  </tr>
                </tbody>
              </Table>
            </>
          )}
        </Modal.Body>

        <Modal.Footer>
          <Button
            variant="secondary"
            onClick={closeConvertModal}
            disabled={isConvertDryRunLoading || isConvertingStaff}
          >
            Cancel
          </Button>
          <Button
            variant="warning"
            onClick={handleConvertStaffToUser}
            disabled={isConvertDryRunLoading || isConvertingStaff || !convertPreview}
          >
            {isConvertingStaff ? "Converting..." : "Confirm Convert"}
          </Button>
        </Modal.Footer>
      </Modal>
    </Container>
  );
};

export default ManageInvoice;
