import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import { Badge, Button, Card, Col, Container, Form, Row, Spinner } from "react-bootstrap";
import Notiflix from "notiflix";
import { PageHeading } from "@/widgets";
import apiHelper from "@/helper/apiHelper";

const SystemSettingsPage = () => {
  const router = useRouter();
  const [maxMissedCalls, setMaxMissedCalls] = useState(3);
  const [welcomeBonus, setWelcomeBonus] = useState(20);
  const [waveCooldownMinutes, setWaveCooldownMinutes] = useState(10);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Which SMS gateway sends login OTPs. "" means follow the server's own
  // OTP_PROVIDER setting, which is how this behaved before it was selectable.
  const [otpProvider, setOtpProvider] = useState("");
  const [effectiveProvider, setEffectiveProvider] = useState("");
  const [providerOptions, setProviderOptions] = useState([]);
  const [health, setHealth] = useState(null);
  const [isTesting, setIsTesting] = useState(false);

  const fetchSettings = useCallback(async () => {
    setIsLoading(true);
    try {
      const resp = await apiHelper.getRequest("settings");
      if (resp?.status) {
        setMaxMissedCalls(resp.data?.maxMissedCalls ?? 3);
        setWelcomeBonus(resp.data?.welcomeBonus ?? 20);
        setWaveCooldownMinutes(resp.data?.waveCooldownMinutes ?? 10);
        setOtpProvider(resp.data?.otpProvider ?? "");
        setEffectiveProvider(resp.data?.effectiveOtpProvider ?? "");
        setProviderOptions(resp.data?.otpProviderOptions ?? []);
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to fetch settings");
      }
    } catch (err) {
      console.error("Fetch settings error:", err);
      Notiflix.Notify.failure("An error occurred while fetching settings");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  const handleSubmit = async (event) => {
    event.preventDefault();

    const numericVal = Number(maxMissedCalls);
    if (!Number.isInteger(numericVal) || numericVal < 1) {
      Notiflix.Notify.failure("Threshold must be a positive integer");
      return;
    }

    const bonusVal = Number(welcomeBonus);
    if (!Number.isInteger(bonusVal) || bonusVal < 0) {
      Notiflix.Notify.failure("Welcome Bonus Coins must be a non-negative integer");
      return;
    }

    const waveVal = Number(waveCooldownMinutes);
    if (!Number.isInteger(waveVal) || waveVal < 1) {
      Notiflix.Notify.failure("Wave Cooldown must be a positive integer (minutes)");
      return;
    }

    setIsSubmitting(true);
    try {
      const resp = await apiHelper.postRequest("settings", {
        maxMissedCalls: numericVal,
        welcomeBonus: bonusVal,
        waveCooldownMinutes: waveVal,
        otpProvider,
      });
      if (resp?.status) {
        setMaxMissedCalls(resp.data?.maxMissedCalls ?? 3);
        setWelcomeBonus(resp.data?.welcomeBonus ?? 20);
        setWaveCooldownMinutes(resp.data?.waveCooldownMinutes ?? 10);
        Notiflix.Notify.success("Settings updated successfully");
        // The saved choice decides what actually sends, so re-read rather than
        // assume the switch took.
        fetchSettings();
      } else {
        Notiflix.Notify.failure(resp?.message || "Failed to update settings");
      }
    } catch (err) {
      console.error("Update settings error:", err);
      Notiflix.Notify.failure("An error occurred while updating settings");
    } finally {
      setIsSubmitting(false);
    }
  };

  const testGateways = async () => {
    setIsTesting(true);
    setHealth(null);
    try {
      const resp = await apiHelper.getRequest("settings/otp-providers/test");
      if (resp?.status) {
        setHealth(resp.data?.results || {});
        setEffectiveProvider(resp.data?.effectiveOtpProvider ?? effectiveProvider);
      } else {
        Notiflix.Notify.failure(resp?.message || "Could not check the gateways");
      }
    } finally {
      setIsTesting(false);
    }
  };

  const LABELS = {
    messagecentral: "Message Central",
    fast2sms: "Fast2SMS",
    twilio: "Twilio",
  };

  return (
    <Container fluid className="p-6">
      <div className="go_back d-flex align-items-center mb-4">
        <i
          className="nav-icon fe fe-arrow-left-circle me-3 text-white fs-3 cursor-pointer"
          onClick={() => router.back()}
          style={{ cursor: "pointer" }}
        />
        <PageHeading heading="System Settings" />
      </div>

      <Row className="justify-content-center">
        <Col lg={8} xl={6}>
          <Card className="shadow-sm border-0 rounded-3">
            <Card.Body className="p-4">
              <div className="mb-4">
                <h4 className="mb-1 text-dark fw-bold">Platform Configuration Settings</h4>
                <p className="text-muted mb-0">
                  Configure dynamic values used throughout the platform, including the threshold for automatic offline status and the sign-up welcome bonus.
                </p>
              </div>

              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-4">
                  <Form.Label className="fw-semibold text-secondary">
                    Max Consecutive Missed Calls
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Enter maximum consecutive missed calls threshold (e.g. 3)"
                    value={maxMissedCalls}
                    onChange={(event) => setMaxMissedCalls(event.target.value)}
                    disabled={isLoading || isSubmitting}
                    className="form-control-lg border-2"
                  />
                  <Form.Text className="text-muted">
                    If a staff member is online but misses this many consecutive calls, they will be automatically set to offline on both Redis presence and MongoDB, and receive an auto-offline push notification.
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-4">
                  <Form.Label className="fw-semibold text-secondary">
                    Welcome Bonus Coins
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="0"
                    step="1"
                    placeholder="Enter welcome bonus coins amount (e.g. 20)"
                    value={welcomeBonus}
                    onChange={(event) => setWelcomeBonus(event.target.value)}
                    disabled={isLoading || isSubmitting}
                    className="form-control-lg border-2"
                  />
                  <Form.Text className="text-muted">
                    The number of free coins credited to a new user's balance upon initial signup.
                  </Form.Text>
                </Form.Group>

                <Form.Group className="mb-4">
                  <Form.Label className="fw-semibold text-secondary">
                    Wave Cooldown (minutes)
                  </Form.Label>
                  <Form.Control
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Enter wave cooldown in minutes (e.g. 10)"
                    value={waveCooldownMinutes}
                    onChange={(event) => setWaveCooldownMinutes(event.target.value)}
                    disabled={isLoading || isSubmitting}
                    className="form-control-lg border-2"
                  />
                  <Form.Text className="text-muted">
                    How often a staff member can "wave" the same online user. A staff can wave a given user only once within this window.
                  </Form.Text>
                </Form.Group>

                <hr className="my-4" />

                <Form.Group className="mb-4">
                  <Form.Label className="fw-bold mb-1">OTP SMS Gateway</Form.Label>
                  <div className="text-muted small mb-2">
                    Which service sends login OTPs to users and staff. The change
                    takes effect within 30 seconds — no deploy needed.
                  </div>

                  <Form.Select
                    value={otpProvider}
                    onChange={(e) => setOtpProvider(e.target.value)}
                    disabled={isLoading || isSubmitting}
                  >
                    <option value="">
                      Use the server default
                      {effectiveProvider ? ` (currently ${LABELS[effectiveProvider] || effectiveProvider})` : ""}
                    </option>
                    {providerOptions.map((o) => (
                      <option key={o.key} value={o.key} disabled={!o.configured}>
                        {LABELS[o.key] || o.key}
                        {o.configured ? "" : " — not configured on the server"}
                      </option>
                    ))}
                  </Form.Select>

                  <div className="mt-2">
                    <span className="text-muted small">Sending OTPs right now: </span>
                    <Badge bg="info">
                      {LABELS[effectiveProvider] || effectiveProvider || "unknown"}
                    </Badge>
                  </div>

                  {providerOptions.find((o) => o.key === (otpProvider || effectiveProvider))?.note && (
                    <div className="text-muted small mt-2">
                      {providerOptions.find((o) => o.key === (otpProvider || effectiveProvider)).note}
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="outline-secondary"
                    size="sm"
                    className="mt-3"
                    onClick={testGateways}
                    disabled={isTesting}
                  >
                    {isTesting ? (
                      <>
                        <Spinner animation="border" size="sm" className="me-2" />
                        Checking...
                      </>
                    ) : (
                      "Check gateways"
                    )}
                  </Button>
                  <div className="text-muted small mt-1">
                    Asks each service whether it would accept a message. Sends no
                    SMS and costs nothing.
                  </div>

                  {health && (
                    <div className="mt-3">
                      {Object.entries(health).map(([key, r]) => (
                        <div key={key} className="d-flex align-items-start gap-2 mb-2">
                          <Badge bg={r.ok ? "success" : "danger"} className="mt-1">
                            {r.ok ? "OK" : "FAIL"}
                          </Badge>
                          <div>
                            <div className="fw-semibold">{LABELS[key] || key}</div>
                            <div className="text-muted small">{r.detail}</div>
                            {r.warning && (
                              <div className="text-warning small">{r.warning}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="text-muted small mt-2">
                    A gateway that fails this check is refused on save, because
                    switching to it would stop every login in the app.
                  </div>
                </Form.Group>

                <div className="d-flex gap-2">
                  <Button
                    type="submit"
                    className="px-4 py-2 text-white fw-bold"
                    variant="primary"
                    disabled={isLoading || isSubmitting}
                  >
                    {isSubmitting ? "Updating..." : "Save Settings"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline-secondary"
                    className="px-4 py-2"
                    onClick={fetchSettings}
                    disabled={isLoading || isSubmitting}
                  >
                    Refresh
                  </Button>
                </div>
              </Form>
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </Container>
  );
};

export default SystemSettingsPage;
