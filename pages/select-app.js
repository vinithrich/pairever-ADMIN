import React from "react";
import { useRouter } from "next/router";
import { Card, Col, Container, Row } from "react-bootstrap";
import AuthLayout from "@/layouts/AuthLayout";
import { getFirstAllowedPath } from "@/helper/accessControl";
import { useAuth } from "@/helper/Context/AuthContext";
import Notiflix from "notiflix";

const SelectAppPage = () => {
  const router = useRouter();
  const { user } = useAuth();

  const handleSelectApp = (appName) => {
    localStorage.setItem("selectedAdminApp", appName);
    const label =
      appName === "flamez" || appName === "1"
        ? "Flamez"
        : appName === "bonding" || appName === "2"
          ? "Bonding"
          : appName === "heylove" || appName === "3"
            ? "Heylove"
            : appName === "doly" || appName === "4"
              ? "Doly"
              : appName === "bestie" || appName === "best" || appName === "5"
                ? "Bestie"
                : appName === "flirtfling" || appName === "flirt fling" || appName === "8"
                  ? "Flirt Fling"
                  : appName === "lovetoday" || appName === "love today" || appName === "6"
                    ? "Lovetoday"
                    : appName === "naughtytalk" || appName === "naughty talk" || appName === "7"
                      ? "NaughtyTalk"
                      : appName === "lovust" || appName === "9"
                        ? "Lovust"
                        : appName === "toxitalk" || appName === "toxi talk" || appName === "10"
                          ? "Toxitalk"
                          : "PairEver";
    Notiflix.Notify.success(`Accessing ${label} Panel`);

    // Redirect to the first permitted dashboard route
    const nextPath = getFirstAllowedPath(user);
    router.push(nextPath);
  };

  return (
    <Container className="d-flex align-items-center justify-content-center min-vh-100 py-5">
      <Row className="justify-content-center w-100">
        <Col md={12} lg={11} xl={10}>
          <div className="text-center mb-5">
            <h1 className="text-white fw-bold mb-2">Select Application Platform</h1>
            <p className="text-white-50">
              Please choose which application data context you want to manage. You can switch this at any time from the sidebar.
            </p>
          </div>

          <Row className="g-4 justify-content-center">
            {/* PairEver */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("0")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15) !important",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow = "0 8px 30px rgba(116, 58, 255, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #743aff 0%, #1e00ff 100%)",
                      boxShadow: "0 0 20px rgba(116, 58, 255, 0.5)",
                    }}
                  >
                    <i className="fe fe-activity text-white fs-1" />
                  </div>
                  <h3 className="text-white fw-bold mb-2">PairEver</h3>
                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the PairEver application.
                  </p>
                </Card.Body>
              </Card>
            </Col>

            {/* Flamez */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("1")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15) !important",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow = "0 8px 30px rgba(255, 75, 75, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #ff4b4b 0%, #ff007b 100%)",
                      boxShadow: "0 0 20px rgba(255, 75, 75, 0.5)",
                    }}
                  >
                    <i className="fe fe-heart text-white fs-1" />
                  </div>
                  <h3 className="text-white fw-bold mb-2">Flamez</h3>
                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the Flamez application.
                  </p>
                </Card.Body>
              </Card>
            </Col>

            {/* Bonding */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("2")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15) !important",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow = "0 8px 30px rgba(0, 200, 150, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #00c896 0%, #007bff 100%)",
                      boxShadow: "0 0 20px rgba(0, 200, 150, 0.5)",
                    }}
                  >
                    <i className="fe fe-users text-white fs-1" />
                  </div>
                  <h3 className="text-white fw-bold mb-2">Bonding</h3>
                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the Bonding application.
                  </p>
                </Card.Body>
              </Card>
            </Col>

            {/* Heylove */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("3")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(255, 0, 123, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background:
                        "linear-gradient(135deg, #ff007b 0%, #9333ea 100%)",
                      boxShadow: "0 0 20px rgba(255, 0, 123, 0.5)",
                    }}
                  >
                    <i
                      className="fe fe-message-circle"
                      style={{
                        fontSize: "38px",
                        color: "#fff",
                        lineHeight: 1,
                      }}
                    />
                  </div>

                  <h3 className="text-white fw-bold mb-2">Heylove</h3>
                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the Heylove application.
                  </p>
                </Card.Body>
              </Card>
            </Col>

            {/* Doly — hidden from app selection (not deleted). Uncomment to show again.
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("4")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(255, 170, 0, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background:
                        "linear-gradient(135deg, #ffaa00 0%, #ff5500 100%)",
                      boxShadow: "0 0 20px rgba(255, 170, 0, 0.5)",
                    }}
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                      style={{
                        width: "80px",
                        height: "80px",
                        background: "linear-gradient(135deg, #ffaa00 0%, #ff5500 100%)",
                        boxShadow: "0 0 20px rgba(255, 170, 0, 0.5)",
                        fontSize: "42px",
                      }}
                    >
                      👩🏻
                    </div>
                  </div>

                  <h3 className="text-white fw-bold mb-2">Doly</h3>
                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the Doly application.
                  </p>
                </Card.Body>
              </Card>
            </Col>
            */}

            {/* Bestie */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("5")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(0, 180, 216, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">

                  {/* Bestie Icon */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #00b4d8 0%, #0077b6 100%)",
                      boxShadow: "0 0 20px rgba(0, 180, 216, 0.5)",
                      fontSize: "42px",
                    }}
                  >
                    🫂
                  </div>

                  <h3 className="text-white fw-bold mb-2">
                    Bestie
                  </h3>

                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the
                    Bestie application.
                  </p>

                </Card.Body>
              </Card>
            </Col>

            {/* Flirt Fling */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("8")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(232, 62, 140, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">

                  {/* Flirt Fling Icon */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #ff4d94 0%, #c2185b 100%)",
                      boxShadow: "0 0 20px rgba(232, 62, 140, 0.5)",
                      fontSize: "42px",
                    }}
                  >
                    😘
                  </div>

                  <h3 className="text-white fw-bold mb-2">
                    Flirt Fling
                  </h3>

                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the
                    Flirt Fling application.
                  </p>

                </Card.Body>
              </Card>
            </Col>

            {/* Lovetoday */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("6")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(5, 150, 105, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">

                  {/* Lovetoday Icon */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
                      boxShadow: "0 0 20px rgba(5, 150, 105, 0.5)",
                      fontSize: "42px",
                    }}
                  >
                    💞
                  </div>

                  <h3 className="text-white fw-bold mb-2">
                    Lovetoday
                  </h3>

                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the
                    Lovetoday application.
                  </p>

                </Card.Body>
              </Card>
            </Col>

            {/* NaughtyTalk */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("7")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(67, 56, 202, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">

                  {/* NaughtyTalk Icon */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #7c3aed 0%, #4338ca 100%)",
                      boxShadow: "0 0 20px rgba(67, 56, 202, 0.5)",
                      fontSize: "42px",
                    }}
                  >
                    💋
                  </div>

                  <h3 className="text-white fw-bold mb-2">
                    NaughtyTalk
                  </h3>

                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the
                    NaughtyTalk application.
                  </p>

                </Card.Body>
              </Card>
            </Col>

            {/* Lovust */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("9")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(244, 63, 94, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">

                  {/* Lovust Icon */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #fb7185 0%, #e11d48 100%)",
                      boxShadow: "0 0 20px rgba(244, 63, 94, 0.5)",
                      fontSize: "42px",
                    }}
                  >
                    💘
                  </div>

                  <h3 className="text-white fw-bold mb-2">
                    Lovust
                  </h3>

                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the
                    Lovust application.
                  </p>

                </Card.Body>
              </Card>
            </Col>

            {/* Toxitalk */}
            <Col sm={6} md={4}>
              <Card
                className="shadow border-0 rounded-4 select-app-card py-5 px-4 text-center cursor-pointer h-100"
                onClick={() => handleSelectApp("10")}
                style={{
                  cursor: "pointer",
                  background: "rgba(255, 255, 255, 0.08)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                  transition: "all 0.3s ease",
                  border: "1px solid rgba(255, 255, 255, 0.15)",
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-8px)";
                  e.currentTarget.style.boxShadow =
                    "0 8px 30px rgba(132, 204, 22, 0.4)";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.12)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "translateY(0)";
                  e.currentTarget.style.boxShadow = "none";
                  e.currentTarget.style.background = "rgba(255, 255, 255, 0.08)";
                }}
              >
                <Card.Body className="d-flex flex-column align-items-center justify-content-center">

                  {/* Toxitalk Icon */}
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center mb-4"
                    style={{
                      width: "80px",
                      height: "80px",
                      background: "linear-gradient(135deg, #a3e635 0%, #4d7c0f 100%)",
                      boxShadow: "0 0 20px rgba(132, 204, 22, 0.5)",
                      fontSize: "42px",
                    }}
                  >
                    🗣️
                  </div>

                  <h3 className="text-white fw-bold mb-2">
                    Toxitalk
                  </h3>

                  <p className="text-white-50 mb-0 small">
                    Manage profiles, call logs, analytics, and settings for the
                    Toxitalk application.
                  </p>

                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Col>
      </Row>
    </Container>
  );
};

SelectAppPage.Layout = AuthLayout;

export default SelectAppPage;
