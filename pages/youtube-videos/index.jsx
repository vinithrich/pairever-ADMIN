import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import {
  Badge,
  Button,
  Card,
  Col,
  Container,
  Form,
  Modal,
  Row,
  Table,
} from "react-bootstrap";
import Notiflix from "notiflix";
import { PageHeading } from "@/widgets";
import apiHelper from "@/helper/apiHelper";

// Mirrors src/utils/youtube.js on the backend. Duplicated deliberately rather
// than fetched: this only drives the live preview, so the admin sees whether a
// link is usable while typing instead of after a failed save. The backend stays
// the authority — it re-parses and rejects anything this is wrong about.
const VIDEO_ID = "([A-Za-z0-9_-]{11})";
const PATTERNS = [
  new RegExp(`[?&]v=${VIDEO_ID}`),
  new RegExp(`youtu\\.be/${VIDEO_ID}`),
  new RegExp(`/shorts/${VIDEO_ID}`),
  new RegExp(`/embed/${VIDEO_ID}`),
  new RegExp(`/v/${VIDEO_ID}`),
  new RegExp(`/live/${VIDEO_ID}`),
];

const extractYoutubeId = (input) => {
  const raw = String(input || "").trim();
  if (!raw) return "";
  if (new RegExp(`^${VIDEO_ID}$`).test(raw)) return raw;
  for (const pattern of PATTERNS) {
    const match = pattern.exec(raw);
    if (match) return match[1];
  }
  return "";
};

const ROLE_LABELS = {
  all: "Everyone",
  user: "Users only",
  staff: "Staff only",
};

const YoutubeVideosPage = () => {
  const router = useRouter();
  const [videos, setVideos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState("create");
  const [currentId, setCurrentId] = useState(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [thumbnail, setThumbnail] = useState("");
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [thumbnailPreview, setThumbnailPreview] = useState("");
  const [targetRole, setTargetRole] = useState("all");
  const [enabled, setEnabled] = useState(true);
  const [sortOrder, setSortOrder] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const parsedId = useMemo(() => extractYoutubeId(youtubeUrl), [youtubeUrl]);

  const fetchVideos = useCallback(async () => {
    setIsLoading(true);
    try {
      const resp = await apiHelper.getAdminRequest("videos");
      if (resp?.status) {
        setVideos(resp.data || []);
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to fetch videos");
      }
    } catch (err) {
      console.error("Fetch videos error:", err);
      Notiflix.Notify.failure("An error occurred while fetching videos");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchVideos();
  }, [fetchVideos]);

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setYoutubeUrl("");
    setThumbnail("");
    setThumbnailFile(null);
    setThumbnailPreview("");
    setTargetRole("all");
    setEnabled(true);
    setSortOrder(0);
  };

  const handleOpenCreate = () => {
    setModalMode("create");
    setCurrentId(null);
    resetForm();
    setShowModal(true);
  };

  const handleOpenEdit = (video) => {
    setModalMode("edit");
    setCurrentId(video._id);
    setTitle(video.title || "");
    setDescription(video.description || "");
    setYoutubeUrl(video.youtubeUrl || "");
    // Only the admin's OWN image round-trips. Putting YouTube's fallback in here
    // would save it as a custom thumbnail, permanently freezing a URL we would
    // otherwise be free to change.
    setThumbnail(video.hasCustomThumbnail ? video.thumbnail : "");
    setThumbnailFile(null);
    setThumbnailPreview(video.hasCustomThumbnail ? video.thumbnail : "");
    setTargetRole(video.targetRole || "all");
    setEnabled(video.enabled !== false);
    setSortOrder(Number(video.sortOrder) || 0);
    setShowModal(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setThumbnailFile(file);
      setThumbnailPreview(URL.createObjectURL(file));
    }
  };

  const handleClearThumbnail = () => {
    setThumbnailFile(null);
    setThumbnail("");
    setThumbnailPreview("");
  };

  const handleSave = async (event) => {
    event.preventDefault();

    if (!title.trim()) {
      Notiflix.Notify.failure("Title is required");
      return;
    }
    if (!youtubeUrl.trim()) {
      Notiflix.Notify.failure("YouTube link is required");
      return;
    }
    if (!parsedId) {
      Notiflix.Notify.failure(
        "That does not look like a YouTube link. Paste a watch, youtu.be, Shorts or embed URL."
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("title", title.trim());
      formData.append("description", description.trim());
      formData.append("youtubeUrl", youtubeUrl.trim());
      formData.append("targetRole", targetRole);
      formData.append("enabled", enabled);
      formData.append("sortOrder", Number(sortOrder) || 0);

      if (thumbnailFile) {
        formData.append("thumbnail", thumbnailFile);
      } else {
        formData.append("thumbnail", thumbnail);
      }

      if (modalMode === "edit") {
        formData.append("videoRecordId", currentId);
      }

      const resp = await apiHelper.postAdminRequest("videos", formData, true);
      if (resp?.status) {
        Notiflix.Notify.success(resp.message || "Saved successfully");
        setShowModal(false);
        fetchVideos();
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to save the video");
      }
    } catch (err) {
      console.error("Save video error:", err);
      Notiflix.Notify.failure("An error occurred while saving the video");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = (video) => {
    Notiflix.Confirm.show(
      "Confirm Delete",
      `Remove "${video.title}" from the app?`,
      "Yes, Delete",
      "Cancel",
      async () => {
        try {
          const resp = await apiHelper.postAdminRequest("videos/delete", {
            videoRecordId: video._id,
          });
          if (resp?.status) {
            Notiflix.Notify.success("Video deleted successfully");
            fetchVideos();
          } else {
            Notiflix.Notify.failure(resp?.message || "Failed to delete the video");
          }
        } catch (err) {
          console.error("Delete video error:", err);
          Notiflix.Notify.failure("An error occurred while deleting the video");
        }
      }
    );
  };

  const handleToggleStatus = async (video) => {
    try {
      // The save endpoint rewrites the whole record, so every field has to go
      // back — anything omitted would be reset to its default.
      const resp = await apiHelper.postAdminRequest("videos", {
        videoRecordId: video._id,
        title: video.title,
        description: video.description || "",
        youtubeUrl: video.youtubeUrl,
        thumbnail: video.hasCustomThumbnail ? video.thumbnail : "",
        targetRole: video.targetRole || "all",
        enabled: !video.enabled,
        sortOrder: video.sortOrder || 0,
      });
      if (resp?.status) {
        Notiflix.Notify.success("Video status updated");
        fetchVideos();
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to update status");
      }
    } catch (err) {
      console.error("Toggle video status error:", err);
      Notiflix.Notify.failure("An error occurred");
    }
  };

  // What the app will actually show: the uploaded image if there is one,
  // otherwise YouTube's own.
  const effectivePreview =
    thumbnailPreview ||
    (parsedId ? `https://img.youtube.com/vi/${parsedId}/hqdefault.jpg` : "");

  return (
    <Container fluid className="p-6">
      <div className="go_back">
        <i
          className="nav-icon fe fe-arrow-left-circle me-2 text-white"
          onClick={() => router.back()}
        />
        <PageHeading heading="YouTube Videos" />
      </div>

      <Card className="shadow-sm mt-4">
        <Card.Body className="d-flex align-items-center justify-content-between">
          <div>
            <h4 className="mb-1">Videos in the apps</h4>
            <p className="text-muted small mb-0">
              Add a YouTube link and an optional thumbnail. Pinned videos (higher
              order) appear first.
            </p>
          </div>
          <Button variant="primary" onClick={handleOpenCreate}>
            <i className="fe fe-plus me-2" />
            Add Video
          </Button>
        </Card.Body>

        <Table responsive className="text-nowrap mb-0 align-middle">
          <thead className="table-light">
            <tr>
              <th>#</th>
              <th>Thumbnail</th>
              <th>Title</th>
              <th>Link</th>
              <th>Audience</th>
              <th className="text-end">Order</th>
              <th>Status</th>
              <th className="text-end">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && !videos.length ? (
              <tr>
                <td colSpan={8} className="text-center py-4 text-muted">
                  Loading videos...
                </td>
              </tr>
            ) : !videos.length ? (
              <tr>
                <td colSpan={8} className="text-center py-4 text-muted">
                  No videos yet. Click <strong>Add Video</strong> to add the first one.
                </td>
              </tr>
            ) : (
              videos.map((video, index) => (
                <tr key={video._id}>
                  <td className="text-muted">{index + 1}</td>
                  <td>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={video.thumbnail}
                      alt={video.title}
                      style={{
                        width: 96,
                        height: 54,
                        objectFit: "cover",
                        borderRadius: 4,
                        background: "#222",
                      }}
                    />
                  </td>
                  <td>
                    <div className="fw-semibold">{video.title}</div>
                    {video.description && (
                      <div
                        className="text-muted small text-truncate"
                        style={{ maxWidth: 260 }}
                      >
                        {video.description}
                      </div>
                    )}
                    {!video.hasCustomThumbnail && (
                      <Badge bg="light" text="dark" className="mt-1">
                        YouTube thumbnail
                      </Badge>
                    )}
                  </td>
                  <td>
                    <a
                      href={video.watchUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="small"
                    >
                      {video.videoId}
                    </a>
                  </td>
                  <td>
                    <Badge bg="info">{ROLE_LABELS[video.targetRole] || video.targetRole}</Badge>
                  </td>
                  <td className="text-end">{video.sortOrder}</td>
                  <td>
                    <Badge
                      bg={video.enabled ? "success" : "secondary"}
                      role="button"
                      onClick={() => handleToggleStatus(video)}
                      title="Click to toggle"
                    >
                      {video.enabled ? "Live" : "Hidden"}
                    </Badge>
                  </td>
                  <td className="text-end">
                    <Button
                      size="sm"
                      variant="outline-primary"
                      className="me-2"
                      onClick={() => handleOpenEdit(video)}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline-danger"
                      onClick={() => handleDelete(video)}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </Card>

      {/* ---------------- Add / Edit ---------------- */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered size="lg">
        <Form onSubmit={handleSave}>
          <Modal.Header closeButton>
            <Modal.Title className="h5">
              {modalMode === "edit" ? "Edit Video" : "Add Video"}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Row className="g-3">
              <Col md={7}>
                <Form.Label className="fw-semibold small mb-1">Title *</Form.Label>
                <Form.Control
                  className="mb-3"
                  value={title}
                  maxLength={120}
                  placeholder="What this video is about"
                  onChange={(e) => setTitle(e.target.value)}
                />

                <Form.Label className="fw-semibold small mb-1">
                  YouTube link *
                </Form.Label>
                <Form.Control
                  value={youtubeUrl}
                  placeholder="https://www.youtube.com/watch?v=..."
                  onChange={(e) => setYoutubeUrl(e.target.value)}
                  isInvalid={Boolean(youtubeUrl.trim()) && !parsedId}
                  isValid={Boolean(parsedId)}
                />
                <div className="small mt-1 mb-3">
                  {parsedId ? (
                    <span className="text-success">Video ID: {parsedId}</span>
                  ) : youtubeUrl.trim() ? (
                    <span className="text-danger">
                      Not a YouTube link we can read.
                    </span>
                  ) : (
                    <span className="text-muted">
                      Watch, youtu.be, Shorts and embed links all work.
                    </span>
                  )}
                </div>

                <Form.Label className="fw-semibold small mb-1">
                  Description
                </Form.Label>
                <Form.Control
                  as="textarea"
                  rows={3}
                  className="mb-3"
                  maxLength={500}
                  placeholder="Optional — shown under the title in the app"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Col>

              <Col md={5}>
                <Form.Label className="fw-semibold small mb-1">Thumbnail</Form.Label>
                <div
                  className="mb-2 d-flex align-items-center justify-content-center"
                  style={{
                    width: "100%",
                    aspectRatio: "16 / 9",
                    background: "#1b1b1b",
                    borderRadius: 6,
                    overflow: "hidden",
                  }}
                >
                  {effectivePreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={effectivePreview}
                      alt="Thumbnail preview"
                      style={{ width: "100%", height: "100%", objectFit: "cover" }}
                    />
                  ) : (
                    <span className="text-muted small">No thumbnail yet</span>
                  )}
                </div>
                <Form.Control
                  type="file"
                  accept="image/*"
                  size="sm"
                  onChange={handleFileChange}
                />
                <div className="text-muted small mt-1">
                  {thumbnailPreview
                    ? "Your own image will be used."
                    : "Leave empty and YouTube's own thumbnail is used automatically."}
                </div>
                {thumbnailPreview && (
                  <Button
                    size="sm"
                    variant="link"
                    className="px-0"
                    onClick={handleClearThumbnail}
                  >
                    Remove and use YouTube&apos;s
                  </Button>
                )}
              </Col>
            </Row>

            <hr />

            <Row className="g-3">
              <Col md={4}>
                <Form.Label className="fw-semibold small mb-1">Show to</Form.Label>
                <Form.Select
                  value={targetRole}
                  onChange={(e) => setTargetRole(e.target.value)}
                >
                  <option value="all">Everyone</option>
                  <option value="user">Users only</option>
                  <option value="staff">Staff only</option>
                </Form.Select>
              </Col>
              <Col md={4}>
                <Form.Label className="fw-semibold small mb-1">
                  Order
                </Form.Label>
                <Form.Control
                  type="number"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
                <div className="text-muted small mt-1">Higher shows first.</div>
              </Col>
              <Col md={4} className="d-flex align-items-end">
                <Form.Check
                  type="switch"
                  id="video-enabled"
                  label={enabled ? "Live in the app" : "Hidden"}
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              variant="secondary"
              onClick={() => setShowModal(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Video"}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </Container>
  );
};

export default YoutubeVideosPage;
