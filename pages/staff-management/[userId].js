import { PageHeading } from "@/widgets";
import { useRouter } from "next/router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Container,
  Card,
  Row,
  Col,
  Badge,
  Button,
  Table,
  Pagination,
  Modal,
  Form,
} from "react-bootstrap";
import { useDispatch } from "react-redux";
import Notiflix from "notiflix";
import SortableHeader from "@/components/SortableHeader";
import apiHelper, { authUrl, getAuthHeaders } from "@/helper/apiHelper";
import { sortRows } from "@/helper/tableSort";
import AppBadge from "@/components/AppBadge";
import {
  GetSingleStaffApi,
  GetStaffWithdrawHistoryApi,
  SendStaffWarningPushApi,
  UpdateStaffApi,
  UpdateStaffApprovalApi,
} from "@/helper/Redux/ReduxThunk/Homepage";

const StaffDetail = () => {
  const HISTORY_PAGE_SIZE = 10;
  const router = useRouter();
  const { userId, mode } = router.query;
  const dispatch = useDispatch();

  const [staff, setStaff] = useState(null);
  // The ID document is fetched as a blob, not linked. It has no public URL, and
  // an <img src> cannot send the Authorization header the route requires.
  const [idDocUrl, setIdDocUrl] = useState("");
  const [idDocError, setIdDocError] = useState("");
  // Bank accounts come from their own admin route — the withdrawal rows below
  // only show the bank fields copied onto a past withdrawal, which say nothing
  // about which accounts a staff has registered or whether they proved them.
  const [bankAccounts, setBankAccounts] = useState([]);
  const [bankDocUrls, setBankDocUrls] = useState({});
  // Admin restrictions. Mirrors the four scopes the backend accepts.
  const [blockForm, setBlockForm] = useState({ scope: "all", mode: "permanent", days: 7, reason: "" });
  const [isBlockSaving, setIsBlockSaving] = useState(false);
  // The reason picklist, loaded from the backend so the team can extend it
  // without a deploy.
  const [blockReasons, setBlockReasons] = useState([]);
  const [isAddingReason, setIsAddingReason] = useState(false);
  const [newReason, setNewReason] = useState("");
  const [callHistory, setCallHistory] = useState([]);
  const [withdrawHistory, setWithdrawHistory] = useState([]);
  const [durations, setDurations] = useState(null);
  const [durationsLoading, setDurationsLoading] = useState(false);
  const [durationRange, setDurationRange] = useState("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [callSortConfig, setCallSortConfig] = useState({
    key: "createdAt",
    direction: "desc",
  });
  const [withdrawSortConfig, setWithdrawSortConfig] = useState({
    key: "createdAt",
    direction: "desc",
  });
  const [callCurrentPage, setCallCurrentPage] = useState(1);
  const [withdrawCurrentPage, setWithdrawCurrentPage] = useState(1);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isSendingNotification, setIsSendingNotification] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    bio: "",
    email: "",
    phone: "",
    dob: "",
    city: "",
    Language: "",
    role: "",
    isBusy: false,
    isOnline: false,
    IDtype: "",
    IDnumber: "",
    formStatus: "",
    image: "",
    imageFile: null,
    rating: 0,
    coinsPerMinute: 0,
    audioCoinsPerMinute: 0,
    videoCoinsPerMinute: 0,
    chatCoinsPerMinute: 0,
  });
  const [notificationForm, setNotificationForm] = useState({
    title: "Reminder",
    body: "",
  });

  const buildFormData = (staffData) => ({
    name: staffData?.name || "",
    bio: staffData?.bio || "",
    email: staffData?.email || "",
    phone: staffData?.phone || "",
    dob: staffData?.dob || "",
    city: staffData?.city || "",
    Language: staffData?.Language || staffData?.language || "",
    role: staffData?.role || "",
    isBusy: Boolean(staffData?.isBusy),
    isOnline: Boolean(staffData?.isOnline),
    IDtype: staffData?.IDtype || "",
    IDnumber: staffData?.IDnumber || "",
    formStatus: staffData?.formStatus || "",
    image: staffData?.image || "",
    imageFile: null,
    rating: staffData?.rating ?? 0,
    coinsPerMinute: staffData?.coinsPerMinute ?? 0,
    audioCoinsPerMinute: staffData?.audioCoinsPerMinute ?? staffData?.coinsPerMinute ?? 0,
    videoCoinsPerMinute: staffData?.videoCoinsPerMinute ?? staffData?.coinsPerMinute ?? 0,
    chatCoinsPerMinute: staffData?.chatCoinsPerMinute ?? staffData?.coinsPerMinute ?? 0,
  });
  // ✅ NEW: earning calculation function
  const formatDuration = (totalSeconds) => {
    const safeSeconds = Math.max(0, Number(totalSeconds) || 0);
    const hours = Math.floor(safeSeconds / 3600);
    const minutes = Math.floor((safeSeconds % 3600) / 60);
    const seconds = safeSeconds % 60;

    const parts = [];

    if (hours) parts.push(`${hours}h`);
    if (minutes || hours) parts.push(`${minutes}m`);
    parts.push(`${seconds}s`);

    return parts.join(" ");
  };

  const formatAmount = (value) => {
    return (Number(value) || 0).toFixed(2);
  };

  const formatWithdrawFee = (withdraw) => {
    const feeAmount = Number(withdraw?.withdrawalFee ?? 0);
    const feeValue = withdraw?.withdrawalFeeValue;
    const feeUnit = withdraw?.withdrawalFeeUnit;

    if (!feeAmount && !feeValue) {
      return "-";
    }

    const feeMeta =
      feeValue !== undefined && feeValue !== null && feeValue !== ""
        ? ` (${feeValue}${feeUnit === "percent" ? "%" : feeUnit ? ` ${feeUnit}` : ""})`
        : "";

    return `Rs ${formatAmount(feeAmount)}${feeMeta}`;
  };

  const fetchStaff = useCallback(async () => {
    if (!userId) return;

    await dispatch(
      GetSingleStaffApi(userId, (resp) => {
        if (resp?.status) {
          setStaff(resp.data);
          // staffEarned comes straight from the call record: what this staff was
          // ACTUALLY credited, including any night bonus and any proration applied
          // when the user's balance ran out mid-call.
          //
          // It used to be recomputed here from hardcoded rates (audio 5, video 10,
          // chat a flat 1.50, with a 60-second minimum) that matched no staff on the
          // platform and no rate the server bills at. A staff on audio 10 saw exactly
          // half of what they were paid, and one on the platform rate of 2 saw more
          // than double. This is the screen an admin opens when a staff queries their
          // pay, so it has to show the paid figure, not a guess at it.
          setCallHistory(resp.callHistory || []);
        } else {
          Notiflix.Notify.failure(
            resp?.message || "Failed to fetch staff details"
          );
        }
      })
    );
  }, [dispatch, userId]);

  const fetchWithdrawHistory = useCallback(async () => {
    if (!userId) return;

    await dispatch(
      GetStaffWithdrawHistoryApi(userId, (resp) => {
        if (resp?.status) {
          setWithdrawHistory(resp.data || []);
        } else {
          setWithdrawHistory([]);
        }
      })
    );
  }, [dispatch, userId]);

  useEffect(() => {
    fetchStaff();
  }, [fetchStaff]);

  useEffect(() => {
    fetchWithdrawHistory();
  }, [fetchWithdrawHistory]);

  useEffect(() => {
    if (staff && mode === "edit" && !showEditModal) {
      setFormData(buildFormData(staff));
      setShowEditModal(true);
    }
  }, [staff, mode, showEditModal]);

  const closeEditModal = () => {
    setShowEditModal(false);

    if (mode === "edit" && userId) {
      router.replace(`/staff-management/${userId}`, undefined, {
        shallow: true,
      });
    }
  };

  const openEditModal = () => {
    setFormData(buildFormData(staff));
    setShowEditModal(true);
  };

  const BLOCK_SCOPES = [
    { key: "all", label: "Hide from users", help: "Staff stays, but disappears from the user app entirely." },
    { key: "video", label: "Block video calls", help: "Video call button hidden for this staff." },
    { key: "audio", label: "Block audio calls", help: "Audio call button hidden for this staff." },
    { key: "chat", label: "Block chat", help: "Chat hidden, and the chat API refuses." },
  ];

  const blockState = staff?.adminBlocks || {};
  const isBlockActive = (scope) => {
    const b = blockState[scope];
    if (!b) return false;
    return Boolean(b.permanent) || Boolean(b.until && new Date(b.until) > new Date());
  };
  const blockDetail = (scope) => {
    const b = blockState[scope] || {};
    if (b.permanent) return "Permanent";
    if (b.until && new Date(b.until) > new Date()) {
      return `Until ${new Date(b.until).toLocaleString()}`;
    }
    return "Not blocked";
  };

  // Online time in the app and time spent speaking with users, for an IST date range.
  const istDay = (offsetDays = 0) =>
    new Date(Date.now() + 330 * 60 * 1000 - offsetDays * 86400000).toISOString().slice(0, 10);

  const durationDates = useMemo(() => {
    if (durationRange === "yesterday") return { from: istDay(1), to: istDay(1) };
    if (durationRange === "custom") {
      if (!customFrom || !customTo || customFrom > customTo) return null;
      return { from: customFrom, to: customTo };
    }
    return { from: istDay(0), to: istDay(0) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [durationRange, customFrom, customTo]);

  const loadDurations = useCallback(async () => {
    if (!staff?._id || !durationDates) {
      setDurations(null);
      return;
    }
    setDurationsLoading(true);
    try {
      const resp = await apiHelper.getRequest(
        `staff-durations/${staff._id}?from=${durationDates.from}&to=${durationDates.to}`
      );
      setDurations(resp?.status ? resp.data : null);
    } catch {
      setDurations(null);
    } finally {
      setDurationsLoading(false);
    }
  }, [staff?._id, durationDates]);

  useEffect(() => {
    loadDurations();
    // Only a range that includes today is still changing; refresh that one each minute.
    if (!durationDates || durationDates.to < istDay(0)) return undefined;
    const timer = setInterval(loadDurations, 60000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadDurations]);

  const loadBlockReasons = useCallback(async () => {
    const resp = await apiHelper.getRequest("staff-block-reasons");
    if (resp?.status) setBlockReasons(resp.data || []);
  }, []);

  useEffect(() => {
    loadBlockReasons();
  }, [loadBlockReasons]);

  // Fetches a private document as a blob. These files have no public URL, so an
  // <img src> cannot reach them — only a request carrying the admin's token can.
  const fetchPrivateDoc = useCallback(async (endpoint) => {
    const resp = await fetch(`${authUrl}/${endpoint}`, { headers: getAuthHeaders() });
    if (!resp.ok) {
      // Every failure path returns JSON, so the body carries the reason.
      const detail = await resp.json().catch(() => null);
      throw new Error(detail?.message || `Could not load document (${resp.status})`);
    }
    return URL.createObjectURL(await resp.blob());
  }, []);

  // The staff's bank accounts, plus each attached document.
  useEffect(() => {
    const staffId = staff?._id;
    if (!staffId) {
      setBankAccounts([]);
      return undefined;
    }

    let cancelled = false;
    const created = [];

    (async () => {
      try {
        const resp = await fetch(`${authUrl}/staff-bank-details/${staffId}`, {
          headers: getAuthHeaders(),
        });
        const body = await resp.json().catch(() => null);
        if (cancelled || !body?.status) return;
        const rows = body.data || [];
        setBankAccounts(rows);

        // Load the proofs in parallel; one failing must not hide the others.
        const pairs = await Promise.all(
          rows
            .filter((r) => r.hasDocument)
            .map(async (r) => {
              try {
                const url = await fetchPrivateDoc(`bank-document/${r._id}`);
                created.push(url);
                return [r._id, url];
              } catch {
                return [r._id, ""];
              }
            })
        );
        if (!cancelled) setBankDocUrls(Object.fromEntries(pairs));
      } catch {
        if (!cancelled) setBankAccounts([]);
      }
    })();

    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [staff?._id, fetchPrivateDoc]);

  // Load the ID document whenever the staff (or their document) changes.
  useEffect(() => {
    const fileName = staff?.IDimage;
    const staffId = staff?._id;
    if (!fileName || !staffId) {
      setIdDocUrl("");
      setIdDocError("");
      return undefined;
    }

    let objectUrl = "";
    let cancelled = false;

    (async () => {
      try {
        setIdDocError("");
        const resp = await fetch(`${authUrl}/staff-id-document/${staffId}`, {
          headers: getAuthHeaders(),
        });
        if (!resp.ok) {
          // Every failure path returns JSON, so the body carries the reason.
          const detail = await resp.json().catch(() => null);
          throw new Error(detail?.message || `Could not load document (${resp.status})`);
        }
        const blob = await resp.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setIdDocUrl(objectUrl);
      } catch (err) {
        if (!cancelled) setIdDocError(err.message || "Could not load document");
      }
    })();

    return () => {
      cancelled = true;
      // Without this the blob stays in memory for the life of the tab.
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [staff?._id, staff?.IDimage]);

  const saveNewReason = async () => {
    const text = newReason.trim();
    if (!text) return;
    const resp = await apiHelper.postRequest("staff-block-reasons", { text });
    if (resp?.status) {
      await loadBlockReasons();
      // Select what was just added — that is why it was typed.
      setBlockForm((p) => ({ ...p, reason: resp.data?.text || text }));
      setNewReason("");
      setIsAddingReason(false);
      Notiflix.Notify.success("Reason added");
    } else {
      Notiflix.Notify.failure(resp?.message || "Could not save the reason");
    }
  };

  const submitBlock = async (mode, scopeOverride) => {
    const scope = scopeOverride || blockForm.scope;
    setIsBlockSaving(true);
    try {
      const resp = await apiHelper.postRequest("staff-block", {
        staffId: userId,
        scope,
        mode,
        days: blockForm.days,
        reason: blockForm.reason,
      });
      if (resp?.status) {
        Notiflix.Notify.success(resp.message || "Updated");
        await fetchStaff();
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to update block");
      }
    } finally {
      setIsBlockSaving(false);
    }
  };

  const openNotifyModal = () => {
    setNotificationForm({
      title: "Reminder",
      body: "",
    });
    setShowNotifyModal(true);
  };

  const closeNotifyModal = (forceClose = false) => {
    if (isSendingNotification && !forceClose) return;

    setShowNotifyModal(false);
    setNotificationForm({
      title: "Reminder",
      body: "",
    });
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
  };

  const handleNotificationChange = (e) => {
    const { name, value } = e.target;
    setNotificationForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0] || null;

    setFormData((prev) => ({
      ...prev,
      imageFile: file,
      image: file ? URL.createObjectURL(file) : prev.image,
    }));
  };

  const handleUpdateStaff = async () => {
    if (!staff?._id) return;

    if (!formData.name.trim()) {
      Notiflix.Notify.failure("Staff name is required");
      return;
    }

    if (!formData.phone.trim()) {
      Notiflix.Notify.failure("Staff phone is required");
      return;
    }

    const payload = new FormData();
    payload.append("userId", staff._id);
    payload.append("staffId", staff._id);
    payload.append("name", formData.name);
    payload.append("bio", formData.bio);
    payload.append("email", formData.email);
    payload.append("phone", formData.phone);
    payload.append("dob", formData.dob);
    payload.append("city", formData.city);
    payload.append("Language", formData.Language);
    payload.append("role", formData.role);
    payload.append("isBusy", formData.isBusy ? "true" : "false");
    payload.append("isOnline", formData.isOnline ? "true" : "false");
    payload.append("IDtype", formData.IDtype);
    payload.append("IDnumber", formData.IDnumber);
    payload.append("formStatus", formData.formStatus);
    payload.append("rating", formData.rating);
    payload.append("coinsPerMinute", formData.coinsPerMinute);
    payload.append("audioCoinsPerMinute", formData.audioCoinsPerMinute);
    payload.append("videoCoinsPerMinute", formData.videoCoinsPerMinute);
    payload.append("chatCoinsPerMinute", formData.chatCoinsPerMinute);

    if (formData.imageFile) {
      payload.append("image", formData.imageFile);
    } else if (formData.image) {
      payload.append("image", formData.image);
    }

    setIsUpdating(true);

    await dispatch(
      UpdateStaffApi(payload, (resp) => {
        if (resp?.status) {
          Notiflix.Notify.success("Staff updated successfully");
          setStaff((prev) => ({
            ...prev,
            ...formData,
            ...(resp?.data || {}),
          }));
          closeEditModal();
          fetchStaff();
        } else {
          Notiflix.Notify.failure(resp?.message || "Update failed");
        }
      })
    );

    setIsUpdating(false);
  };

  const handleSendNotification = async () => {
    if (!staff?._id) return;

    const title = notificationForm.title.trim();
    const body = notificationForm.body.trim();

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
          userId: staff._id,
          staffId: staff._id,
          targetUserId: staff._id,
          memberID: staff.memberID,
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

  const handleApprove = async () => {
    const isConfirmed = window.confirm(
      `Are you sure you want to approve ${staff?.name || "this staff"}?`
    );

    if (!isConfirmed) return;

    await dispatch(
      UpdateStaffApprovalApi(
        { staffId: staff._id, status: "1" },
        (resp) => {
          if (resp?.status) {
            Notiflix.Notify.success("Staff approved successfully");
            setStaff((prev) => ({ ...prev, isApproved: "1" }));
          } else {
            Notiflix.Notify.failure(resp?.message || "Approval failed");
          }
        }
      )
    );
  };

  const handleReject = async () => {
    const isConfirmed = window.confirm(
      `Are you sure you want to reject ${staff?.name || "this staff"}?`
    );

    if (!isConfirmed) return;

    await dispatch(
      UpdateStaffApprovalApi(
        { staffId: staff._id, status: "2" },
        (resp) => {
          if (resp?.status) {
            Notiflix.Notify.success("Staff rejected successfully");
            setStaff((prev) => ({ ...prev, isApproved: "2" }));
          } else {
            Notiflix.Notify.failure(resp?.message || "Rejection failed");
          }
        }
      )
    );
  };

  const handleCallSort = (key) => {
    setCallSortConfig((prev) => ({
      key,
      direction:
        prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleWithdrawSort = (key) => {
    setWithdrawSortConfig((prev) => ({
      key,
      direction:
        prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const sortedCallHistory = useMemo(() => {
    const getValue = {
      serialNumber: (_, index) => index + 1,
      createdAt: (call) => call.createdAt || "",
      callType: (call) => call.callType || "",
      callDuration: (call) => call.callDuration ?? 0,
      userName: (call) => call.userName || "",
      userPhone: (call) => call.userPhone || "",
      userSpentAmount: (call) => call.userSpentAmount ?? 0,
      staffEarned: (call) => Number(call.staffEarned) || 0,
    };

    return sortRows(
      callHistory.map((call, index) => ({ ...call, __index: index })),
      {
        ...callSortConfig,
        getValue: (call) =>
          getValue[callSortConfig.key]?.(call, call.__index) ?? "",
      }
    );
  }, [callHistory, callSortConfig]);

  const sortedWithdrawHistory = useMemo(() => {
    const getValue = {
      serialNumber: (_, index) => index + 1,
      createdAt: (withdraw) => withdraw.createdAt || "",
      amount: (withdraw) => withdraw.amount ?? 0,
      requestedAmount: (withdraw) => withdraw.requestedAmount ?? withdraw.amount ?? 0,
      withdrawalFee: (withdraw) => withdraw.withdrawalFee ?? 0,
      finalAmount: (withdraw) => withdraw.finalAmount ?? withdraw.amount ?? 0,
      statusLabel: (withdraw) => withdraw.statusLabel || "",
      UPI: (withdraw) => withdraw.UPI || "",
      bankHolderName: (withdraw) => withdraw.bankHolderName || "",
      accountNumber: (withdraw) => withdraw.accountNumber || "",
      IFSC: (withdraw) => withdraw.IFSC || "",
    };

    return sortRows(
      withdrawHistory.map((withdraw, index) => ({ ...withdraw, __index: index })),
      {
        ...withdrawSortConfig,
        getValue: (withdraw) =>
          getValue[withdrawSortConfig.key]?.(withdraw, withdraw.__index) ?? "",
      }
    );
  }, [withdrawHistory, withdrawSortConfig]);

  const totalCallPages = Math.max(
    1,
    Math.ceil(sortedCallHistory.length / HISTORY_PAGE_SIZE)
  );
  const totalWithdrawPages = Math.max(
    1,
    Math.ceil(sortedWithdrawHistory.length / HISTORY_PAGE_SIZE)
  );

  const callPageStart = (callCurrentPage - 1) * HISTORY_PAGE_SIZE;
  const withdrawPageStart = (withdrawCurrentPage - 1) * HISTORY_PAGE_SIZE;

  const paginatedCallHistory = useMemo(
    () =>
      sortedCallHistory.slice(
        callPageStart,
        callPageStart + HISTORY_PAGE_SIZE
      ),
    [sortedCallHistory, callPageStart]
  );

  const paginatedWithdrawHistory = useMemo(
    () =>
      sortedWithdrawHistory.slice(
        withdrawPageStart,
        withdrawPageStart + HISTORY_PAGE_SIZE
      ),
    [sortedWithdrawHistory, withdrawPageStart]
  );

  useEffect(() => {
    setCallCurrentPage(1);
  }, [callSortConfig, callHistory.length]);

  useEffect(() => {
    setWithdrawCurrentPage(1);
  }, [withdrawSortConfig, withdrawHistory.length]);

  const renderPagination = (currentPage, totalPages, onPageChange) => {
    if (totalPages <= 1) return null;

    const items = [];
    const startPage = Math.max(1, currentPage - 1);
    const endPage = Math.min(totalPages, currentPage + 1);

    for (let page = startPage; page <= endPage; page += 1) {
      items.push(
        <Pagination.Item
          key={page}
          active={page === currentPage}
          onClick={() => onPageChange(page)}
        >
          {page}
        </Pagination.Item>
      );
    }

    return (
      <div className="d-flex justify-content-end px-3 py-3 border-top">
        <Pagination className="mb-0">
          <Pagination.Prev
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
          />
          {startPage > 1 ? (
            <>
              <Pagination.Item onClick={() => onPageChange(1)}>
                1
              </Pagination.Item>
              {startPage > 2 ? <Pagination.Ellipsis disabled /> : null}
            </>
          ) : null}
          {items}
          {endPage < totalPages ? (
            <>
              {endPage < totalPages - 1 ? (
                <Pagination.Ellipsis disabled />
              ) : null}
              <Pagination.Item onClick={() => onPageChange(totalPages)}>
                {totalPages}
              </Pagination.Item>
            </>
          ) : null}
          <Pagination.Next
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
          />
        </Pagination>
      </div>
    );
  };

  if (!userId || !staff) {
    return (
      <Container fluid className="p-6">
        <PageHeading heading="Staff Details" />
        <p>Loading staff details...</p>
      </Container>
    );
  }

  const totalDurationSpent = callHistory.reduce(
    (total, call) => total + (Number(call.callDuration) || 0),
    0
  );

  const totalWithdrawHistory = (() => {
    const directValue =
      staff?.totalWithdrawHistory ??
      staff?.withdrawHistoryAmount ??
      staff?.totalWithdrawAmount ??
      staff?.withdrawAmount;

    if (directValue !== undefined && directValue !== null && directValue !== "") {
      return Number(directValue) || 0;
    }

    const totalEarned = Number(staff?.staffEarned) || 0;
    const pendingBalance = Number(staff?.pendingBalance) || 0;
    return Math.max(totalEarned - pendingBalance, 0);
  })();

  const approvalStatus =
    staff.isApproved === "0"
      ? "Pending"
      : staff.isApproved === "1"
        ? "Approved"
        : staff.isApproved === "2"
          ? "Rejected"
          : "-";

  const approvalBadge =
    staff.isApproved === "0"
      ? "warning"
      : staff.isApproved === "1"
        ? "success"
        : staff.isApproved === "2"
          ? "danger"
          : "secondary";

  return (
    <Container fluid className="p-6">
      <Button variant="secondary" onClick={() => router.back()}>
        Back
      </Button>

      <PageHeading heading="Staff Details" />

      <Card className="mb-4 shadow-sm">
        <Card.Body>
          <Row className="align-items-center">
            <Col md={2}>
              <img
                src={staff.image || "/avatar.png"}
                alt="profile"
                className="img-fluid rounded"
                style={{ width: "120px", height: "120px", objectFit: "cover" }}
              />
            </Col>
            <Col md={6}>
              <h4 className="mb-1">{staff.name}</h4>
              <p className="mb-1 text-muted">
                Member ID: <b>{staff.memberID}</b>
              </p>
              <Badge bg={staff.isOnline ? "success" : "secondary"}>
                {staff.isOnline ? "Online" : "Offline"}
              </Badge>
              <Badge bg={staff.isBusy ? "warning" : "success"} className="ms-2">
                {staff.isBusy ? "Busy" : "Available"}
              </Badge>
            </Col>
            <Col md={4} className="text-md-end">
              <Badge bg="primary" className="me-2">
                {staff.role}
              </Badge>
              <Badge bg={approvalBadge}>{approvalStatus}</Badge>

              <div className="mt-3">
                <Button
                  size="sm"
                  variant="warning"
                  className="me-2"
                  onClick={openEditModal}
                >
                  Edit Staff
                </Button>
                <Button
                  size="sm"
                  variant="info"
                  className="me-2"
                  onClick={openNotifyModal}
                >
                  Send Notification
                </Button>

                {staff.isApproved === "0" && (
                  <>
                    <Button
                      size="sm"
                      variant="success"
                      className="me-2"
                      onClick={handleApprove}
                    >
                      Approve
                    </Button>

                    <Button size="sm" variant="danger" onClick={handleReject}>
                      Reject
                    </Button>
                  </>
                )}

                {staff.isApproved === "1" && (
                  <Button size="sm" variant="success" disabled>
                    Approved
                  </Button>
                )}

                {staff.isApproved === "2" && (
                  <Button size="sm" variant="danger" disabled>
                    Rejected
                  </Button>
                )}
              </div>
            </Col>
          </Row>
        </Card.Body>
      </Card>


      <Row>
        <Col md={6}>
          <Card className="mb-4 shadow-sm">
            <Card.Header>Basic Information</Card.Header>
            <Card.Body>
              <p><b>Name:</b> {staff.name}</p>
              <p><b>Email:</b> {staff.email}</p>
              <p><b>Phone:</b> {staff.phone}</p>
              <p><b>Date of Birth:</b> {staff.dob}</p>
              {/* <p><b>Date of Birth:</b> {staff.dob}</p> */}
              <p><b>City:</b> {staff.city}</p>
              <p><b>Language:</b> {staff.Language}</p>
              <p><b>Rating:</b> {staff.rating ?? 0}</p>
              <p><b>Audio Call amount per Minute:</b> {staff.audioCoinsPerMinute ?? staff.coinsPerMinute ?? 0}</p>
              <p><b>Video Call amount per Minute:</b> {staff.videoCoinsPerMinute ?? staff.coinsPerMinute ?? 0}</p>
              <p><b>Chat amount per Minute:</b> {staff.chatCoinsPerMinute ?? staff.coinsPerMinute ?? 0}</p>
            </Card.Body>
          </Card>
        </Col>

        <Col md={6}>
          <Card className="mb-4 shadow-sm">
            <Card.Header>ID Verification</Card.Header>
            <Card.Body>
              <p><b>ID Type:</b> {staff.IDtype}</p>
              <p><b>ID Number:</b> {staff.IDnumber}</p>
              <p><b>Form Status:</b> {staff.formStatus}</p>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Row>
        <Col md={3}>
          <Card className="mb-4 shadow-sm">
            <Card.Header>Total Earnings</Card.Header>
            <Card.Body>
              <h5 className="text-success">Rs {formatAmount(staff.staffEarned)}</h5>
            </Card.Body>
          </Card>
        </Col>

        <Col md={3}>
          <Card className="mb-4 shadow-sm">
            <Card.Header>Pending Balance</Card.Header>
            <Card.Body>
              <h5 className="text-warning">Rs {formatAmount(staff.pendingBalance)}</h5>
            </Card.Body>
          </Card>
        </Col>

        <Col md={3}>
          <Card className="mb-4 shadow-sm">
            <Card.Header>Total Withdraw History</Card.Header>
            <Card.Body>
              <h5 className="text-info mb-0">Rs {formatAmount(totalWithdrawHistory)}</h5>
            </Card.Body>
          </Card>
        </Col>

        <Col md={3}>
          <Card className="mb-4 shadow-sm">
            <Card.Header>Total Duration Spent</Card.Header>
            <Card.Body>
              <h5 className="text-primary mb-0">
                {formatDuration(totalDurationSpent)}
              </h5>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      <Card className="mb-4 shadow-sm">
        <Card.Header className="d-flex flex-wrap align-items-center gap-2">
          <span className="me-auto">Online &amp; Speaking Duration</span>
          <Form.Select
            size="sm"
            style={{ width: "auto" }}
            value={durationRange}
            onChange={(e) => setDurationRange(e.target.value)}
          >
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="custom">Custom date</option>
          </Form.Select>
          {durationRange === "custom" && (
            <>
              <Form.Control
                type="date"
                size="sm"
                style={{ width: "auto" }}
                value={customFrom}
                max={customTo || istDay(0)}
                onChange={(e) => setCustomFrom(e.target.value)}
              />
              <span>to</span>
              <Form.Control
                type="date"
                size="sm"
                style={{ width: "auto" }}
                value={customTo}
                min={customFrom || undefined}
                max={istDay(0)}
                onChange={(e) => setCustomTo(e.target.value)}
              />
            </>
          )}
        </Card.Header>
        <Card.Body>
          {durationRange === "custom" && !durationDates ? (
            <p className="text-muted mb-0">Select a From and To date.</p>
          ) : (
            <Row>
              <Col md={6}>
                <small className="text-muted d-block mb-1">
                  Total Online Duration ({durationRange === "today" ? "Today" : durationRange === "yesterday" ? "Yesterday" : "Selected range"})
                </small>
                <h5 className="text-success mb-0">
                  {durationsLoading && !durations ? "Loading..." : durations ? formatDuration(durations.onlineSeconds) : "-"}
                </h5>
              </Col>
              <Col md={6}>
                <small className="text-muted d-block mb-1">
                  Speaking Duration ({durationRange === "today" ? "Today" : durationRange === "yesterday" ? "Yesterday" : "Selected range"})
                </small>
                <h5 className="text-primary mb-0">
                  {durationsLoading && !durations ? "Loading..." : durations ? formatDuration(durations.speakingSeconds) : "-"}
                </h5>
                {durations && <small className="text-muted">{durations.calls} calls</small>}
              </Col>
            </Row>
          )}
        </Card.Body>
      </Card>

      <Card className="mb-4 shadow-sm">
        <Card.Header>Areas of Interest</Card.Header>
        <Card.Body>
          {staff.areaOfInterest?.length > 0 ? (
            staff.areaOfInterest.map((item, i) => (
              <Badge key={i} bg="info" className="me-2 mb-2">
                {item.title}
              </Badge>
            ))
          ) : (
            <p>No interests added</p>
          )}
        </Card.Body>
      </Card>

      <Card className="mb-4 shadow-sm">
        <Card.Header>ID Document</Card.Header>
        <Card.Body>
          {/* ID Type and ID Number are already shown in the ID Verification card
              above; this card is the document itself. */}
          {!staff.IDimage ? (
            <div className="text-muted small">
              No document on file. Documents are collected from new registrations
              only, so staff who registered earlier have none.
            </div>
          ) : idDocError ? (
            <div className="text-danger small">{idDocError}</div>
          ) : !idDocUrl ? (
            <div className="text-muted small">Loading document…</div>
          ) : (
            <>
              <img
                src={idDocUrl}
                alt="Staff ID document"
                style={{ maxWidth: "100%", maxHeight: 420, borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)" }}
              />
              <div className="text-muted small mt-2">
                Visible to admins with staff management permission. This image has
                no public link and is not served from the uploads folder.
              </div>
            </>
          )}
        </Card.Body>
      </Card>

      <Card className="mb-4 shadow-sm">
        <Card.Header>Bank Accounts</Card.Header>
        <Card.Body>
          {bankAccounts.length === 0 ? (
            <div className="text-muted small">No bank account saved.</div>
          ) : (
            bankAccounts.map((acc, i) => (
              <div key={acc._id} className={i > 0 ? "mt-4 pt-4 border-top" : ""}>
                <Row className="g-2">
                  <Col md={6}>
                    <p className="mb-1"><b>Holder:</b> {acc.bankHolderName || <span className="text-muted">—</span>}</p>
                    <p className="mb-1"><b>Bank:</b> {acc.bankNamee || <span className="text-muted">—</span>}</p>
                    <p className="mb-1"><b>Account Number:</b> {acc.accountNumber || <span className="text-muted">—</span>}</p>
                  </Col>
                  <Col md={6}>
                    <p className="mb-1"><b>IFSC:</b> {acc.IFSC || <span className="text-muted">—</span>}</p>
                    <p className="mb-1"><b>UPI:</b> {acc.UPI || <span className="text-muted">—</span>}</p>
                    <p className="mb-1">
                      <b>Added:</b>{" "}
                      {acc.createdAt ? new Date(acc.createdAt).toLocaleString() : <span className="text-muted">—</span>}
                    </p>
                  </Col>
                </Row>

                {!acc.hasDocument ? (
                  <div className="text-muted small mt-2">
                    No proof document. Documents are collected from new bank
                    accounts only, so accounts added earlier have none.
                  </div>
                ) : bankDocUrls[acc._id] ? (
                  <img
                    src={bankDocUrls[acc._id]}
                    alt="Bank proof document"
                    className="mt-2"
                    style={{ maxWidth: "100%", maxHeight: 360, borderRadius: 8, border: "1px solid rgba(255,255,255,0.15)" }}
                  />
                ) : bankDocUrls[acc._id] === "" ? (
                  <div className="text-danger small mt-2">Could not load the document.</div>
                ) : (
                  <div className="text-muted small mt-2">Loading document…</div>
                )}
              </div>
            ))
          )}
        </Card.Body>
      </Card>

      <Card className="mb-4 shadow-sm">
        <Card.Header>Account Info</Card.Header>
        <Card.Body>
          <p>
            <b>Created At:</b> {new Date(staff.createdAt).toLocaleString()}
          </p>
          <p>
            <b>Approved At:</b>{" "}
            {staff.approvedAt ? (
              new Date(staff.approvedAt).toLocaleString()
            ) : staff.isApproved === "1" ? (
              // Approved before the date was recorded. Saying so is better than an
              // empty field, which reads as "approved just now" or as a bug.
              <span className="text-muted">Approved — date not recorded</span>
            ) : (
              <span className="text-muted">Not approved</span>
            )}
          </p>
          <p>
            <b>Last Updated:</b> {new Date(staff.updatedAt).toLocaleString()}
          </p>
          <p><b>IP Address:</b> {staff.ip}</p>
        </Card.Body>
      </Card>

      {/* ---------------- Admin restrictions ---------------- */}
      <Card className="mt-4 shadow-sm">
        <Card.Header>
          <h5 className="mb-0">Restrictions</h5>
          <small className="text-muted">
            Blocking never deletes the staff member — their account, history and earnings
            stay. It only stops them being offered to users. A timed block lifts itself.
          </small>
        </Card.Header>

        <Card.Body>
          {/* Set these first — the Block buttons below read them. */}
          <Row className="g-3 align-items-end mb-4">
            <Col xs={6} md={3}>
              <Form.Label className="fw-semibold small mb-1">Days (for timed blocks)</Form.Label>
              <Form.Control
                type="number"
                min="1"
                value={blockForm.days}
                onChange={(e) => setBlockForm((p) => ({ ...p, days: e.target.value }))}
              />
            </Col>
            <Col xs={12} md={9}>
              <Form.Label className="fw-semibold small mb-1">
                Reason (optional, stored with the block)
              </Form.Label>
              <div className="d-flex gap-2">
                <Form.Select
                  value={blockForm.reason}
                  onChange={(e) => setBlockForm((p) => ({ ...p, reason: e.target.value }))}
                >
                  <option value="">No reason</option>
                  {blockReasons.map((item) => (
                    <option key={item.id} value={item.text}>
                      {item.text}
                    </option>
                  ))}
                </Form.Select>
                <Button
                  variant="outline-secondary"
                  title="Add a new reason"
                  onClick={() => setIsAddingReason((v) => !v)}
                >
                  {isAddingReason ? "×" : "+"}
                </Button>
              </div>

              {isAddingReason && (
                <div className="d-flex gap-2 mt-2">
                  <Form.Control
                    autoFocus
                    maxLength={120}
                    placeholder="e.g. face not displaying"
                    value={newReason}
                    onChange={(e) => setNewReason(e.target.value)}
                    // Enter saves, so adding one does not need the mouse.
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        saveNewReason();
                      }
                    }}
                  />
                  <Button variant="primary" onClick={saveNewReason} disabled={!newReason.trim()}>
                    Save
                  </Button>
                </div>
              )}
            </Col>
          </Row>

          <Table responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th>Restriction</th>
                <th>Status</th>
                <th className="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              {BLOCK_SCOPES.map((item) => {
                const active = isBlockActive(item.key);
                return (
                  <tr key={item.key}>
                    <td>
                      <div className="fw-semibold">{item.label}</div>
                      <div className="text-muted small">{item.help}</div>
                    </td>
                    <td>
                      <Badge bg={active ? "danger" : "secondary"}>
                        {active ? "Blocked" : "Allowed"}
                      </Badge>
                      <div className="text-muted small mt-1">{blockDetail(item.key)}</div>
                      {/* The reason is recorded with every block; show it, or it
                          may as well not have been asked for. */}
                      {active && blockState[item.key]?.reason && (
                        <div className="small mt-1">
                          <span className="text-muted">Reason: </span>
                          <span className="fst-italic">{blockState[item.key].reason}</span>
                        </div>
                      )}
                      {active && blockState[item.key]?.at && (
                        <div className="text-muted small">
                          Set {new Date(blockState[item.key].at).toLocaleString()}
                        </div>
                      )}
                    </td>
                    <td className="text-end">
                      {active ? (
                        <Button
                          size="sm"
                          variant="outline-success"
                          disabled={isBlockSaving}
                          onClick={() => submitBlock("clear", item.key)}
                        >
                          Lift block
                        </Button>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="outline-danger"
                            className="me-2"
                            disabled={isBlockSaving}
                            onClick={() => submitBlock("temporary", item.key)}
                          >
                            Block {blockForm.days}d
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={isBlockSaving}
                            onClick={() => submitBlock("permanent", item.key)}
                          >
                            Permanent
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </Table>

        </Card.Body>
      </Card>

      <Card className="mt-4 shadow-sm">
        <Card.Header>
          <h5 className="mb-0">Call History</h5>
        </Card.Header>

        <Card.Body className="p-0">
          {callHistory.length > 0 ? (
            <>
              <Table responsive hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th><SortableHeader label="#" sortKey="serialNumber" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="Date" sortKey="createdAt" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="Call Type" sortKey="callType" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="Duration (sec)" sortKey="callDuration" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="From App" sortKey="appLabel" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="User Name" sortKey="userName" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="User Phone" sortKey="userPhone" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="Coins Spent" sortKey="userSpentAmount" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                    <th><SortableHeader label="Staff Earned" sortKey="staffEarned" sortConfig={callSortConfig} onSort={handleCallSort} /></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedCallHistory.map((call, index) => (
                    <tr key={call._id}>
                      <td>{callPageStart + index + 1}</td>
                      <td>{new Date(call.createdAt).toLocaleString()}</td>
                      <td>
                        <Badge bg="info">{call.callType}</Badge>
                      </td>
                      <td>{call.callDuration}</td>
                      <td>
                        {/* Blank when the caller was deleted and their memberID
                            carries no recognisable app prefix. */}
                        <AppBadge appName={call.appName} label={call.appLabel} />
                      </td>
                      <td>{call.userName}</td>
                      <td>{call.userPhone}</td>
                      <td className="text-danger">
                        {formatAmount(call.userSpentAmount)}
                      </td>
                      <td className="text-success">
                        Rs {formatAmount(call.staffEarned)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              {renderPagination(
                callCurrentPage,
                totalCallPages,
                setCallCurrentPage
              )}
            </>
          ) : (
            <div className="p-4 text-center text-muted">
              No call history found
            </div>
          )}
        </Card.Body>
      </Card>

      <Card className="mt-4 shadow-sm">
        <Card.Header>
          <h5 className="mb-0">Withdraw History</h5>
        </Card.Header>

        <Card.Body className="p-0">
          {withdrawHistory.length > 0 ? (
            <>
              <Table responsive hover className="mb-0">
                <thead className="table-light">
                  <tr>
                    <th><SortableHeader label="#" sortKey="serialNumber" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Date" sortKey="createdAt" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Requested" sortKey="requestedAmount" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Fee" sortKey="withdrawalFee" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Final Amount" sortKey="finalAmount" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Status" sortKey="statusLabel" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="UPI" sortKey="UPI" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Bank Holder" sortKey="bankHolderName" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="Account Number" sortKey="accountNumber" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                    <th><SortableHeader label="IFSC" sortKey="IFSC" sortConfig={withdrawSortConfig} onSort={handleWithdrawSort} /></th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedWithdrawHistory.map((withdraw, index) => {
                    const withdrawStatus = withdraw.statusLabel || "-";
                    const withdrawBadge =
                      withdraw.statusCode === "0"
                        ? "warning"
                        : withdraw.statusCode === "1"
                          ? "success"
                          : withdraw.statusCode === "2"
                            ? "danger"
                            : "secondary";

                    return (
                      <tr key={withdraw.id || `${withdraw.createdAt}-${index}`}>
                        <td>{withdrawPageStart + index + 1}</td>
                        <td>{withdraw.displayDate || "-"}</td>
                        <td className="text-primary">
                          Rs {formatAmount(withdraw.requestedAmount ?? withdraw.amount)}
                        </td>
                        <td>{formatWithdrawFee(withdraw)}</td>
                        <td className="text-success">
                          Rs {formatAmount(withdraw.finalAmount ?? withdraw.amount)}
                        </td>
                        <td>
                          <Badge bg={withdrawBadge}>{withdrawStatus}</Badge>
                        </td>
                        <td>{withdraw.UPI || "-"}</td>
                        <td>{withdraw.bankHolderName || "-"}</td>
                        <td>{withdraw.accountNumber || "-"}</td>
                        <td>{withdraw.IFSC || "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
              {renderPagination(
                withdrawCurrentPage,
                totalWithdrawPages,
                setWithdrawCurrentPage
              )}
            </>
          ) : (
            <div className="p-4 text-center text-muted">
              No withdraw history found
            </div>
          )}
        </Card.Body>
      </Card>

      <Modal show={showEditModal} onHide={closeEditModal} centered>
        <Modal.Header closeButton>
          <Modal.Title>Edit Staff</Modal.Title>
        </Modal.Header>

        <Modal.Body>
          <Form>
            <Form.Group className="mb-3">
              <Form.Label>Name</Form.Label>
              <Form.Control
                name="name"
                value={formData.name}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Bio</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                name="bio"
                value={formData.bio}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Profile Image</Form.Label>
              {formData.image ? (
                <div className="mb-2">
                  <img
                    src={formData.image}
                    alt="staff preview"
                    className="rounded"
                    style={{ width: "80px", height: "80px", objectFit: "cover" }}
                  />
                </div>
              ) : null}
              <Form.Control
                type="file"
                accept="image/*"
                onChange={handleImageChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Email</Form.Label>
              <Form.Control
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Phone</Form.Label>
              <Form.Control
                name="phone"
                value={formData.phone}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Date of Birth</Form.Label>
              <Form.Control
                name="dob"
                value={formData.dob}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>City</Form.Label>
              <Form.Control
                name="city"
                value={formData.city}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Language</Form.Label>
              <Form.Control
                name="Language"
                value={formData.Language}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Role</Form.Label>
              <Form.Control
                name="role"
                value={formData.role}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Check
              className="mb-3"
              type="checkbox"
              label="Busy Status"
              name="isBusy"
              checked={formData.isBusy}
              onChange={handleInputChange}
            />

            <Form.Check
              className="mb-3"
              type="checkbox"
              label="Online Status"
              name="isOnline"
              checked={formData.isOnline}
              onChange={handleInputChange}
            />

            <Form.Group className="mb-3">
              <Form.Label>ID Type</Form.Label>
              <Form.Control
                name="IDtype"
                value={formData.IDtype}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>ID Number</Form.Label>
              <Form.Control
                name="IDnumber"
                value={formData.IDnumber}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Form Status</Form.Label>
              <Form.Control
                name="formStatus"
                value={formData.formStatus}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Rating</Form.Label>
              <Form.Control
                type="number"
                name="rating"
                value={formData.rating}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Audio Call per Minute</Form.Label>
              <Form.Control
                type="number"
                name="audioCoinsPerMinute"
                value={formData.audioCoinsPerMinute}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Video Call per Minute</Form.Label>
              <Form.Control
                type="number"
                name="videoCoinsPerMinute"
                value={formData.videoCoinsPerMinute}
                onChange={handleInputChange}
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Chat per Minute</Form.Label>
              <Form.Control
                type="number"
                name="chatCoinsPerMinute"
                value={formData.chatCoinsPerMinute}
                onChange={handleInputChange}
              />
            </Form.Group>
          </Form>
        </Modal.Body>

        <Modal.Footer>
          <Button variant="secondary" onClick={closeEditModal}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={handleUpdateStaff}
            disabled={isUpdating}
          >
            {isUpdating ? "Updating..." : "Update Staff"}
          </Button>
        </Modal.Footer>
      </Modal>

      <Modal show={showNotifyModal} onHide={closeNotifyModal} centered>
        <Modal.Header closeButton={!isSendingNotification}>
          <Modal.Title>Send Staff Notification</Modal.Title>
        </Modal.Header>

        <Modal.Body>
          <p className="text-muted mb-3">
            Sending to: <b>{staff?.name || staff?.phone || "-"}</b>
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
    </Container>
  );
};

export default StaffDetail;
