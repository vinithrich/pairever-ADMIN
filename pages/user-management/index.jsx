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
import TablePagination from "@/components/TablePagination";
import SortableHeader from "@/components/SortableHeader";
import useUrlPageState from "@/hooks/useUrlPageState";
import useResetPageOnChange from "@/hooks/useResetPageOnChange";
import { sortRows } from "@/helper/tableSort";

import Notiflix from "notiflix";
import {
  DeleteUserApi,
  GetUserListApi,
  SendUserPushApi,
  ToggleUserBlockApi,
} from "@/helper/Redux/ReduxThunk/Homepage";

const formatCoins = (value) => Math.round(Number(value) || 0).toLocaleString("en-IN");

// Where this user signed up.
//
// Users have only ever registered inside the app — there is no public web signup
// for them the way there now is for hosts — so a record with no registrationSource
// is an app registration, not an unknown one. The field is read rather than assumed
// so that the day a web signup exists, this column is already telling the truth.
const SOURCE_LABELS = {
  app: { label: "App", variant: "bg-secondary" },
  website: { label: "Website", variant: "bg-info" },
};
const sourceOf = (user) => SOURCE_LABELS[user?.registrationSource] || SOURCE_LABELS.app;

const ManageInvoice = () => {
  const router = useRouter();
  const dispatch = useDispatch();

  const [userList, setUserList] = useState([]);
  const [currentPage, setCurrentPage] = useUrlPageState();
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [fromDateFilter, setFromDateFilter] = useState("");
  const [toDateFilter, setToDateFilter] = useState("");
  const [loginFilter, setLoginFilter] = useState("");
  const [appFilter, setAppFilter] = useState("");
  const [leadsPerPage] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [pageDataCount, setPageDataCount] = useState(0);
  const [totalDataCount, setTotalDataCount] = useState(0);
  const [deletingUserId, setDeletingUserId] = useState("");
  const [selectedUser, setSelectedUser] = useState(null);
  const [showNotifyModal, setShowNotifyModal] = useState(false);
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
  const resetPageOnSearchChange = useResetPageOnChange(setCurrentPage, searchQuery);

  useEffect(() => {
    if (router.isReady && router.query.appName) {
      setAppFilter(router.query.appName);
    }
  }, [router.isReady, router.query.appName]);

  const getUserDetails = useCallback(async () => {
    const queryParams = {
      page: currentPage,
      limit: leadsPerPage,
    };

    if (debouncedSearchQuery) {
      queryParams.search = debouncedSearchQuery;
    }

    if (dateFilter) {
      queryParams.date = dateFilter;
    }

    if (fromDateFilter) {
      queryParams.fromDate = fromDateFilter;
      queryParams.startDate = fromDateFilter;
    }

    if (toDateFilter) {
      queryParams.toDate = toDateFilter;
      queryParams.endDate = toDateFilter;
    }

    if (loginFilter) {
      queryParams.isLogin = loginFilter;
      queryParams.verified = loginFilter;
    }

    if (appFilter) {
      queryParams.appName = appFilter;
    }

    await dispatch(
      GetUserListApi(queryParams, (resp) => {
        if (resp?.status) {
          const users = resp.data || [];

          setUserList(users);
          setTotalPages(resp.pagination?.totalPages || 1);
          setPageDataCount(resp.count ?? users.length);
          setTotalDataCount(resp.total ?? resp.pagination?.total ?? users.length);
        } else {
          setUserList([]);
          setTotalPages(1);
          setPageDataCount(0);
          setTotalDataCount(0);
          Notiflix.Notify.failure(resp?.message || "Failed to fetch users");
        }
      })
    );
  }, [
    currentPage,
    dateFilter,
    dispatch,
    fromDateFilter,
    leadsPerPage,
    loginFilter,
    appFilter,
    debouncedSearchQuery,
    toDateFilter,
  ]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
      resetPageOnSearchChange(searchQuery);
    }, 400);

    return () => clearTimeout(timeoutId);
  }, [searchQuery, setCurrentPage]);

  useEffect(() => {
    getUserDetails();
  }, [getUserDetails]);

  const handleSearch = (e) => {
    setSearchQuery(e.target.value);
  };

  const handleFilterChange = (setter) => (event) => {
    setter(event.target.value);
    setCurrentPage(1);
  };

  const clearFilters = () => {
    setSearchQuery("");
    setDebouncedSearchQuery("");
    setDateFilter("");
    setFromDateFilter("");
    setToDateFilter("");
    setLoginFilter("");
    setAppFilter("");
    setCurrentPage(1);
  };

  const paginate = (page) => {
    if (page < 1 || page > totalPages || page === currentPage) {
      return;
    }

    setCurrentPage(page);
  };

  const handleSort = (key) => {
    setSortConfig((prev) => ({
      key,
      direction:
        prev.key === key && prev.direction === "asc" ? "desc" : "asc",
    }));
  };

  const handleDeleteUser = useCallback(
    async (userId) => {
      if (!userId || deletingUserId) {
        return;
      }

      const isConfirmed = window.confirm(
        "Are you sure you want to delete this user?"
      );

      if (!isConfirmed) {
        return;
      }

      setDeletingUserId(userId);

      try {
        const resp = await dispatch(DeleteUserApi({ userId }));

        if (resp?.status) {
          Notiflix.Notify.success(resp?.message || "User deleted successfully");

          if (userList.length === 1 && currentPage > 1) {
            setCurrentPage((prev) => prev - 1);
          } else {
            await getUserDetails();
          }
        } else {
          Notiflix.Notify.failure(resp?.message || "Failed to delete user");
        }
      } finally {
        setDeletingUserId("");
      }
    },
    [currentPage, deletingUserId, dispatch, getUserDetails, setCurrentPage, userList.length]
  );

  const [blockingUserId, setBlockingUserId] = useState("");

  const handleToggleBlockUser = useCallback(
    (user) => {
      const isCurrentlyBlocked = Boolean(user?.isBlocked);
      const actionText = isCurrentlyBlocked ? "unblock" : "block";

      Notiflix.Confirm.show(
        `Confirm ${actionText.charAt(0).toUpperCase() + actionText.slice(1)}`,
        `Are you sure you want to ${actionText} user "${user.name || user.phone || user._id}"?`,
        "Yes",
        "No",
        async () => {
          setBlockingUserId(user._id);
          try {
            await dispatch(
              ToggleUserBlockApi(
                { userId: user._id, isBlocked: !isCurrentlyBlocked },
                (resp) => {
                  if (resp?.status) {
                    Notiflix.Notify.success(resp.message || `User ${actionText}ed successfully`);
                    getUserDetails();
                  } else {
                    Notiflix.Notify.failure(resp?.message || `Failed to ${actionText} user`);
                  }
                }
              )
            );
          } finally {
            setBlockingUserId("");
          }
        }
      );
    },
    [dispatch, getUserDetails]
  );

  const openAuditReport = (user) => {
    const identifier = user?.memberID || user?.phone || user?._id;

    if (!identifier) {
      Notiflix.Notify.failure("User audit identifier not found");
      return;
    }

    router.push(`/user-audit-report/${encodeURIComponent(identifier)}`);
  };

  const openNotifyModal = (user) => {
    setSelectedUser(user);
    setNotificationForm({
      title: "Someone is waiting for you",
      body: "Someone is waiting for you. Open Pair Ever now and connect.",
    });
    setShowNotifyModal(true);
  };

  const closeNotifyModal = (forceClose = false) => {
    if (isSendingNotification && !forceClose) return;

    setShowNotifyModal(false);
    setSelectedUser(null);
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

    if (!selectedUser?._id) {
      Notiflix.Notify.failure("Please select a user");
      return;
    }

    if (!title || !body) {
      Notiflix.Notify.failure("Please enter notification title and message");
      return;
    }

    setIsSendingNotification(true);

    await dispatch(
      SendUserPushApi(
        {
          title,
          body,
          roleTarget: "user",
          userId: selectedUser._id,
          targetUserId: selectedUser._id,
          memberID: selectedUser.memberID,
          coinBalance: selectedUser.coinBalance ?? 0,
          screen: "user_home",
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
      name: (user) => user.name || "",
      phone: (user) => user.phone || "",
      gender: (user) => user.gender || "",
      DOB: (user) => user.DOB || "",
      Language: (user) => user.Language || "",
      coinBalance: (user) => user.coinBalance ?? 0,
      role: (user) => user.role || "",
      status: (user) => (user.isLogin ? "Online" : "Offline"),
      registrationSource: (user) => sourceOf(user).label,
      createdAt: (user) => user.createdAt || "",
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
        <PageHeading heading="User Management" />
      </div>


      <div className="d-flex justify-content-between w-100">
        <Form className="w-100">
          <Row className="g-3 align-items-end">
            <Col xs={12} md={4} lg={3}>
            <Form.Label className="text-white fw-bold">Search</Form.Label>
            <Form.Control
              type="search"
              placeholder="Search Name / Phone / Gender / Language"
              value={searchQuery}
              onChange={handleSearch}
            />
            </Col>

            <Col xs={12} sm={6} md={3} lg={2}>
              <Form.Label className="text-white fw-bold">Single Date</Form.Label>
              <Form.Control
                type="date"
                value={dateFilter}
                onChange={handleFilterChange(setDateFilter)}
              />
            </Col>

            <Col xs={12} sm={6} md={3} lg={2}>
              <Form.Label className="text-white fw-bold">From Date</Form.Label>
              <Form.Control
                type="date"
                value={fromDateFilter}
                onChange={handleFilterChange(setFromDateFilter)}
              />
            </Col>

            <Col xs={12} sm={6} md={3} lg={2}>
              <Form.Label className="text-white fw-bold">To Date</Form.Label>
              <Form.Control
                type="date"
                value={toDateFilter}
                min={fromDateFilter || undefined}
                onChange={handleFilterChange(setToDateFilter)}
              />
            </Col>

            <Col xs={12} sm={6} md={3} lg={2}>
              <Form.Label className="text-white fw-bold">Status</Form.Label>
              <Form.Select
                value={loginFilter}
                onChange={handleFilterChange(setLoginFilter)}
              >
                <option value="">All</option>
                <option value="true">Online / Verified</option>
                <option value="false">Offline / Unverified</option>
              </Form.Select>
            </Col>

            <Col xs={12} md="auto">
              <Button type="button" variant="outline-light" onClick={clearFilters}>
                Clear
              </Button>
            </Col>
          </Row>
        </Form>
      </div>


      <Row className="mt-6">
        <Col md={12}>
          <Card>
            <div className="d-flex flex-wrap justify-content-between gap-2 px-3 py-3 border-bottom">
              <div className="fw-semibold text-white">
                Data Count: {pageDataCount}
              </div>
              <div className="text-white-50">
                Total Matching Users: {totalDataCount}
              </div>
            </div>

            <Table responsive className="text-nowrap mb-0">
              <thead className="table-light">
                <tr>
                  <th><SortableHeader label="S.No" sortKey="serialNumber" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Name" sortKey="name" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Phone" sortKey="phone" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Gender" sortKey="gender" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="DOB" sortKey="DOB" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Language" sortKey="Language" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Coins" sortKey="coinBalance" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Role" sortKey="role" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Status" sortKey="status" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Platform" sortKey="appName" sortConfig={sortConfig} onSort={handleSort} /></th>
                  <th><SortableHeader label="Registered On" sortKey="registrationSource" sortConfig={sortConfig} onSort={handleSort} /></th>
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
                      <td>
                        {user._id ? (
                          <Link
                            href={`/user-management/${user._id}`}
                            className="text-decoration-none fw-semibold"
                          >
                            {user.name || "-"}
                          </Link>
                        ) : (
                          user.name || "-"
                        )}
                      </td>
                      <td>{user.phone || "-"}</td>
                      <td>{user.gender || "-"}</td>
                      <td>{user.DOB || "-"}</td>
                      <td>{user.Language || "-"}</td>
                      <td>{formatCoins(user.coinBalance)}</td>
                      <td>{user.role || "-"}</td>
                      <td>
                        <div className="d-flex flex-column gap-1 align-items-start">
                          {user.isBlocked ? (
                            <span className="badge bg-danger">Blocked</span>
                          ) : user.isLogin ? (
                            <span className="badge bg-success">Online</span>
                          ) : (
                            <span className="badge bg-secondary">Offline</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            user.appName && (user.appName.toLowerCase() === "flamez" || user.appName === "1")
                              ? "bg-danger"
                              : user.appName && (user.appName.toLowerCase() === "bonding" || user.appName === "2")
                              ? "bg-success"
                              : user.appName && (user.appName.toLowerCase() === "heylove" || user.appName === "3")
                              ? "bg-info"
                              : user.appName && (user.appName.toLowerCase() === "doly" || user.appName === "4")
                              ? "bg-warning text-dark"
                              : user.appName && (user.appName.toLowerCase() === "bestie" || user.appName.toLowerCase() === "best" || user.appName === "5")
                              ? "bg-dark"
                              : user.appName && (user.appName.toLowerCase() === "flirtfling" || user.appName.toLowerCase() === "flirt fling" || user.appName === "8")
                              ? ""
                              : user.appName && (user.appName.toLowerCase() === "lovetoday" || user.appName.toLowerCase() === "love today" || user.appName === "6")
                              ? ""
                              : user.appName && (user.appName.toLowerCase() === "naughtytalk" || user.appName.toLowerCase() === "naughty talk" || user.appName === "7")
                              ? ""
                              : user.appName && (user.appName.toLowerCase() === "lovust" || user.appName === "9")
                              ? ""
                              : user.appName && (user.appName.toLowerCase() === "toxitalk" || user.appName.toLowerCase() === "toxi talk" || user.appName === "10")
                              ? ""
                              : "bg-primary"
                          }`}
                          // Every Bootstrap badge colour is already assigned to another app,
                          // so the apps added after Bestie carry their own brand colour
                          // here rather than sharing one. Values match APP_COLORS in
                          // components/AppBadge.jsx.
                          style={
                            user.appName && (user.appName.toLowerCase() === "flirtfling" || user.appName.toLowerCase() === "flirt fling" || user.appName === "8")
                              ? { backgroundColor: "#e83e8c", color: "#fff" }
                              : user.appName && (user.appName.toLowerCase() === "lovetoday" || user.appName.toLowerCase() === "love today" || user.appName === "6")
                              ? { backgroundColor: "#059669", color: "#fff" }
                              : user.appName && (user.appName.toLowerCase() === "naughtytalk" || user.appName.toLowerCase() === "naughty talk" || user.appName === "7")
                              ? { backgroundColor: "#4338ca", color: "#fff" }
                              : user.appName && (user.appName.toLowerCase() === "lovust" || user.appName === "9")
                              ? { backgroundColor: "#e11d48", color: "#fff" }
                              : user.appName && (user.appName.toLowerCase() === "toxitalk" || user.appName.toLowerCase() === "toxi talk" || user.appName === "10")
                              ? { backgroundColor: "#4d7c0f", color: "#fff" }
                              : undefined
                          }
                        >
                          {user.appName
                            ? user.appName.toLowerCase() === "flamez" || user.appName === "1"
                              ? "Flamez"
                              : user.appName.toLowerCase() === "bonding" || user.appName === "2"
                              ? "Bonding"
                              : user.appName.toLowerCase() === "heylove" || user.appName === "3"
                              ? "Heylove"
                              : user.appName.toLowerCase() === "doly" || user.appName === "4"
                              ? "Doly"
                              : user.appName.toLowerCase() === "bestie" || user.appName.toLowerCase() === "best" || user.appName === "5"
                              ? "Bestie"
                              : user.appName.toLowerCase() === "flirtfling" || user.appName.toLowerCase() === "flirt fling" || user.appName === "8"
                              ? "Flirt Fling"
                              : user.appName.toLowerCase() === "lovetoday" || user.appName.toLowerCase() === "love today" || user.appName === "6"
                              ? "Lovetoday"
                              : user.appName.toLowerCase() === "naughtytalk" || user.appName.toLowerCase() === "naughty talk" || user.appName === "7"
                              ? "NaughtyTalk"
                              : user.appName.toLowerCase() === "lovust" || user.appName === "9"
                              ? "Lovust"
                              : user.appName.toLowerCase() === "toxitalk" || user.appName.toLowerCase() === "toxi talk" || user.appName === "10"
                              ? "Toxitalk"
                              : user.appName === "0"
                              ? "PairEver"
                              : user.appName
                            : "PairEver"}
                        </span>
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
                        {/* The time of day carried by the same createdAt stamp. Kept in
                            its own column because the date alone cannot show a burst of
                            signups inside one minute, which is what fake accounts look
                            like. */}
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
                            onClick={() => router.push(`/user-management/${user._id}`)}
                          >
                            View
                          </button>
                          <button
                            className="btn btn-sm btn-warning"
                            onClick={() => openAuditReport(user)}
                          >
                            Audit Report
                          </button>
                          <button
                            className="btn btn-sm btn-info"
                            onClick={() => openNotifyModal(user)}
                          >
                            Notify
                          </button>
                          <button
                            className={`btn btn-sm ${user.isBlocked ? "btn-success" : "btn-dark"}`}
                            onClick={() => handleToggleBlockUser(user)}
                            disabled={blockingUserId === user._id}
                          >
                            {blockingUserId === user._id
                              ? "Processing..."
                              : user.isBlocked
                              ? "Unblock"
                              : "Block"}
                          </button>
                          <button
                            className="btn btn-sm btn-danger"
                            onClick={() => handleDeleteUser(user._id)}
                            disabled={deletingUserId === user._id}
                          >
                            {deletingUserId === user._id ? "Deleting..." : "Delete"}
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
          <Modal.Title>Send User Notification</Modal.Title>
        </Modal.Header>

        <Modal.Body>
          <p className="text-muted mb-3">
            Sending to: <b>{selectedUser?.name || selectedUser?.phone || "-"}</b>
            {" "}({formatCoins(selectedUser?.coinBalance)} coins)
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
                placeholder="Type message for this user"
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

export default ManageInvoice;
