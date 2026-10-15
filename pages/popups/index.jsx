import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  Button,
  Card,
  Col,
  Container,
  Form,
  Modal,
  Row,
  Table,
  Badge,
} from "react-bootstrap";
import Notiflix from "notiflix";
import { PageHeading } from "@/widgets";
import apiHelper from "@/helper/apiHelper";

// <input type="datetime-local"> wants "YYYY-MM-DDTHH:mm" in LOCAL time, while the
// API returns UTC ISO. Converting through the local offset keeps the time the
// admin sees the same as the time they typed.
const toLocalInput = (value) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const fromLocalInput = (value) =>
  value ? new Date(value).toISOString() : "";

const PopupsManagementPage = () => {
  const router = useRouter();
  const [popups, setPopups] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("create"); // "create" or "edit"
  const [currentPopupId, setCurrentPopupId] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState("");
  const [targetRole, setTargetRole] = useState("all");
  const [enabled, setEnabled] = useState(true);
  const [isWelcome, setIsWelcome] = useState(false);
  // "popup"  — shown once, then dismissed for good.
  // "notice" — a slide on the app's notice board, shown until it expires or is
  //            switched off. No dismissal.
  const [displayMode, setDisplayMode] = useState("popup");
  const [sortOrder, setSortOrder] = useState(0);
  const [actionType, setActionType] = useState("none");
  const [actionValue, setActionValue] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [sendPush, setSendPush] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchPopups = useCallback(async () => {
    setIsLoading(true);
    try {
      const resp = await apiHelper.getRequest("popups");
      if (resp?.status) {
        setPopups(resp.data || []);
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to fetch popups");
      }
    } catch (err) {
      console.error("Fetch popups error:", err);
      Notiflix.Notify.failure("An error occurred while fetching popups");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPopups();
  }, [fetchPopups]);

  const handleOpenCreate = () => {
    setModalMode("create");
    setCurrentPopupId(null);
    setTitle("");
    setDescription("");
    setImage("");
    setImageFile(null);
    setImagePreview("");
    setTargetRole("all");
    setEnabled(true);
    setIsWelcome(false);
    setDisplayMode("popup");
    setSortOrder(0);
    setActionType("none");
    setActionValue("");
    setStartsAt("");
    setEndsAt("");
    setSendPush(false);
    setShowModal(true);
  };

  const handleOpenEdit = (popup) => {
    setModalMode("edit");
    setCurrentPopupId(popup._id);
    setTitle(popup.title || "");
    setDescription(popup.description || "");
    setImage(popup.image || "");
    setImageFile(null);
    setImagePreview(popup.image || "");
    setTargetRole(popup.targetRole || "all");
    setEnabled(popup.enabled !== undefined ? popup.enabled : true);
    setIsWelcome(popup.isWelcome !== undefined ? popup.isWelcome : false);
    setDisplayMode(popup.displayMode === "notice" ? "notice" : "popup");
    setSortOrder(Number(popup.sortOrder) || 0);
    setActionType(popup.actionType || "none");
    setActionValue(popup.actionValue || "");
    setStartsAt(toLocalInput(popup.startsAt));
    setEndsAt(toLocalInput(popup.endsAt));
    // Never pre-checked on an edit: re-saving to fix a typo must not notify
    // everyone a second time.
    setSendPush(false);
    setShowModal(true);
  };

  const handleCloseModal = () => {
    setShowModal(false);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setImageFile(file);
      setImagePreview(URL.createObjectURL(file));
    }
  };

  const handleSavePopup = async (event) => {
    event.preventDefault();

    if (!title.trim() || !description.trim()) {
      Notiflix.Notify.failure("Title and Description are required");
      return;
    }

    if (actionType === "url" && !actionValue.trim()) {
      Notiflix.Notify.failure("Enter the link to open, or set Opens to Nothing");
      return;
    }

    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
      Notiflix.Notify.failure("Show until must be after Show from");
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("targetRole", targetRole);
      formData.append("enabled", enabled);
      // A welcome popup is a one-time greeting for new users, which a notice
      // board slide can never be.
      formData.append("isWelcome", displayMode === "notice" ? false : isWelcome);
      formData.append("displayMode", displayMode);
      formData.append("sortOrder", Number(sortOrder) || 0);
      formData.append("actionType", actionType);
      formData.append("actionValue", actionType === "url" ? actionValue.trim() : "");
      formData.append("startsAt", fromLocalInput(startsAt));
      formData.append("endsAt", fromLocalInput(endsAt));
      formData.append("sendPush", sendPush);

      if (imageFile) {
        formData.append("image", imageFile);
      } else {
        formData.append("image", image);
      }

      if (modalMode === "edit") {
        formData.append("popupId", currentPopupId);
      }

      const resp = await apiHelper.postRequest("popups", formData, true);
      if (resp?.status) {
        Notiflix.Notify.success(
          resp.push?.queued
            ? `${resp.message || "Saved"} — push notification queued`
            : resp.message || "Saved successfully"
        );
        setShowModal(false);
        fetchPopups();
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to save popup");
      }
    } catch (err) {
      console.error("Save popup error:", err);
      Notiflix.Notify.failure("An error occurred while saving the popup");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeletePopup = (popupId) => {
    Notiflix.Confirm.show(
      "Confirm Delete",
      "Are you sure you want to delete this popup? This will also remove read history for all users.",
      "Yes, Delete",
      "Cancel",
      async () => {
        try {
          const resp = await apiHelper.postRequest("popups/delete", { popupId });
          if (resp?.status) {
            Notiflix.Notify.success("Popup deleted successfully");
            fetchPopups();
          } else {
            Notiflix.Notify.failure(resp?.message || "Failed to delete popup");
          }
        } catch (err) {
          console.error("Delete popup error:", err);
          Notiflix.Notify.failure("An error occurred while deleting the popup");
        }
      }
    );
  };

  const handleToggleStatus = async (popup) => {
    try {
      // Every field has to go back, not just `enabled`: the save endpoint
      // rewrites the whole record, so anything left out here would be reset to
      // its default — a notice would silently turn back into a popup.
      const payload = {
        popupId: popup._id,
        title: popup.title,
        description: popup.description,
        image: popup.image,
        targetRole: popup.targetRole,
        enabled: !popup.enabled,
        isWelcome: popup.isWelcome,
        displayMode: popup.displayMode || "popup",
        sortOrder: popup.sortOrder || 0,
        actionType: popup.actionType || "none",
        actionValue: popup.actionValue || "",
        startsAt: popup.startsAt || "",
        endsAt: popup.endsAt || "",
      };
      const resp = await apiHelper.postRequest("popups", payload);
      if (resp?.status) {
        Notiflix.Notify.success("Popup status updated");
        fetchPopups();
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to update status");
      }
    } catch (err) {
      console.error("Toggle popup status error:", err);
      Notiflix.Notify.failure("An error occurred");
    }
  };

  return (
    <Container fluid className="p-6">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <div className="go_back d-flex align-items-center">
          <i
            className="nav-icon fe fe-arrow-left-circle me-3 text-white fs-3 cursor-pointer"
            onClick={() => router.back()}
            style={{ cursor: "pointer" }}
          />
          <PageHeading heading="Popups & Notices" />
        </div>
        <Button variant="primary" className="text-white fw-bold px-4" onClick={handleOpenCreate}>
          Create Popup / Notice
        </Button>
      </div>

      <Row>
        <Col md={12}>
          <Card className="shadow-sm border-0 rounded-3">
            <Card.Body className="p-0">
              <Table responsive hover className="align-middle mb-0">
                <thead className="bg-light">
                  <tr>
                    <th className="px-4 py-3">Image</th>
                    <th className="py-3">Title</th>
                    <th className="py-3">Description</th>
                    <th className="py-3">Type</th>
                    <th className="py-3">Target Role</th>
                    <th className="py-3">Welcome Popup</th>
                    <th className="py-3">Status</th>
                    <th className="py-3 text-end px-4">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoading ? (
                    <tr>
                      <td colSpan="8" className="text-center py-5 text-muted">
                        Loading popups...
                      </td>
                    </tr>
                  ) : popups.length === 0 ? (
                    <tr>
                      <td colSpan="8" className="text-center py-5 text-muted">
                        Nothing configured yet. Click &quot;Create Popup / Notice&quot; to add one.
                      </td>
                    </tr>
                  ) : (
                    popups.map((popup) => (
                      <tr key={popup._id}>
                        <td className="px-4">
                          {popup.image ? (
                            <img
                              src={popup.image}
                              alt={popup.title}
                              style={{ width: "50px", height: "50px", objectFit: "cover", borderRadius: "4px" }}
                            />
                          ) : (
                            <div
                              style={{
                                width: "50px",
                                height: "50px",
                                borderRadius: "4px",
                                background: "#4a4a4a",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: "10px",
                                color: "#ccc"
                              }}
                            >
                              No Img
                            </div>
                          )}
                        </td>
                        <td className="fw-semibold text-white">{popup.title}</td>
                        <td className="text-break" style={{ maxWidth: "350px" }}>
                          {popup.description}
                        </td>
                        <td>
                          <Badge bg={popup.displayMode === "notice" ? "warning" : "dark"}>
                            {popup.displayMode === "notice" ? "Notice" : "Popup"}
                          </Badge>
                          {popup.endsAt && (
                            <div className="small text-muted mt-1">
                              until {new Date(popup.endsAt).toLocaleDateString()}
                            </div>
                          )}
                        </td>
                        <td>
                          <Badge
                            bg={
                              popup.targetRole === "staff"
                                ? "info"
                                : popup.targetRole === "user"
                                ? "primary"
                                : "secondary"
                            }
                            className="text-capitalize"
                          >
                            {popup.targetRole}
                          </Badge>
                        </td>
                        <td>
                          <Badge bg={popup.isWelcome ? "success" : "secondary"}>
                            {popup.isWelcome ? "Yes" : "No"}
                          </Badge>
                        </td>
                        <td>
                          <Form.Check
                            type="switch"
                            id={`popup-status-${popup._id}`}
                            checked={popup.enabled}
                            onChange={() => handleToggleStatus(popup)}
                          />
                        </td>
                        <td className="text-end px-4">
                          <Button
                            variant="outline-primary"
                            size="sm"
                            className="me-2"
                            onClick={() => handleOpenEdit(popup)}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleDeletePopup(popup._id)}
                          >
                            Delete
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Create / Edit Modal */}
      <Modal show={showModal} onHide={handleCloseModal} centered size="lg">
        <Modal.Header closeButton>
          <Modal.Title className="fw-bold">
            {modalMode === "create" ? "Create" : "Edit"}{" "}
            {displayMode === "notice" ? "Notice" : "Popup"}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSavePopup}>
          {/* The form is taller than the screen on smaller displays, and the
              footer has the Save button in it — so the body scrolls on its own
              rather than letting the dialog run off the bottom. */}
          <Modal.Body style={{ maxHeight: "calc(100vh - 230px)", overflowY: "auto" }}>
            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Popup Title *</Form.Label>
              <Form.Control
                type="text"
                placeholder="Enter popup title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Description *</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder="Enter detailed description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Popup Image</Form.Label>
              <Form.Control
                type="file"
                accept="image/*"
                onChange={handleFileChange}
              />
              {imagePreview && (
                <div className="mt-2 text-center border p-2 rounded bg-light">
                  <img
                    src={imagePreview}
                    alt="Preview"
                    style={{ maxHeight: "150px", maxWidth: "100%", objectFit: "contain" }}
                  />
                </div>
              )}
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Type *</Form.Label>
              <Form.Select
                value={displayMode}
                onChange={(e) => setDisplayMode(e.target.value)}
              >
                <option value="popup">Popup — shown once, then dismissed</option>
                <option value="notice">Notice — stays on the notice board</option>
              </Form.Select>
              <Form.Text className="text-muted">
                {displayMode === "notice"
                  ? "Appears as a slide on the notice board inside the app. Everyone keeps seeing it until it expires or you switch it off — use this for leaderboards, bonuses and anything ongoing."
                  : "Interrupts once with a dialog. Each person sees it a single time and it never comes back — use this for a one-off announcement."}
              </Form.Text>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Target Audience Role</Form.Label>
              <Form.Select
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
              >
                <option value="all">All Users & Staff</option>
                <option value="user">Users Only</option>
                <option value="staff">Staff Only</option>
              </Form.Select>
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label className="fw-semibold">Opens when tapped</Form.Label>
              <Form.Select
                value={actionType}
                onChange={(e) => setActionType(e.target.value)}
              >
                <option value="none">Nothing — just the message</option>
                <option value="leaderboard">The leaderboard screen</option>
                <option value="night_bonus">The night call bonus screen</option>
                <option value="url">A link</option>
              </Form.Select>
              <Form.Text className="text-muted">
                An app version that does not know a screen yet simply shows the
                message with no button, so this is safe to set.
              </Form.Text>
            </Form.Group>

            {actionType === "url" && (
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold">Link *</Form.Label>
                <Form.Control
                  type="text"
                  placeholder="https://..."
                  value={actionValue}
                  onChange={(e) => setActionValue(e.target.value)}
                />
              </Form.Group>
            )}

            {displayMode === "notice" && (
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold">Slider position</Form.Label>
                <Form.Control
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
                <Form.Text className="text-muted">
                  Higher comes first on the board. Leave at 0 and the newest
                  notice leads.
                </Form.Text>
              </Form.Group>
            )}

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label className="fw-semibold">Show from</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                  />
                  <Form.Text className="text-muted">Blank = right away.</Form.Text>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label className="fw-semibold">Show until</Form.Label>
                  <Form.Control
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                  />
                  <Form.Text className="text-muted">
                    Blank = until you switch it off. Worth setting for anything
                    that stops being true, like this week&apos;s leaderboard.
                  </Form.Text>
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-2">
              <Form.Check
                type="checkbox"
                id="popup-enabled-checkbox"
                label="Enabled (Show to target role)"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />
            </Form.Group>

            {/* A welcome greeting is one-time by nature, so it only applies to
                popups. */}
            {displayMode === "popup" && (
              <Form.Group className="mb-2">
                <Form.Check
                  type="checkbox"
                  id="popup-welcome-checkbox"
                  label="Is Welcome Popup (New users only)"
                  checked={isWelcome}
                  onChange={(e) => setIsWelcome(e.target.checked)}
                />
              </Form.Group>
            )}

            {/* <Form.Group className="mb-3">
              <Form.Check
                type="checkbox"
                id="popup-push-checkbox"
                label="Also send a push notification now"
                checked={sendPush}
                onChange={(e) => setSendPush(e.target.checked)}
                disabled={!enabled}
              />
              <Form.Text className="text-muted">
                {enabled
                  ? "This waits in the app either way; the push is what makes someone look now. Only people with notifications enabled receive it."
                  : "Enable it first — a push is not sent for something nobody can open."}
              </Form.Text>
            </Form.Group> */}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={handleCloseModal} disabled={isSubmitting}>
              Close
            </Button>
            <Button variant="primary" className="text-white" type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Popup"}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Container>
  );
};

export default PopupsManagementPage;
