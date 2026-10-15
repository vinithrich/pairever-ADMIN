import React from "react";
import { Badge, ButtonGroup, Button } from "react-bootstrap";

/**
 * Picks which app the settings on the page apply to.
 *
 * The user app and the staff app are separate builds with their own version
 * numbers and APK files, so they each keep their own update and maintenance
 * settings. Without this, a force update aimed at users also told staff to
 * install a build that was never theirs.
 */
const AudienceToggle = ({
  audience,
  onChange,
  disabled = false,
  // False while this audience is still reading the shared values saved before
  // the split — worth saying, so an admin knows a save here affects one side.
  isAudienceSpecific = true,
  isLoading = false,
}) => (
  <div className="mb-4">
    <div className="d-flex align-items-center gap-2 mb-2">
      <span className="fw-bold">Applies to</span>
      {!isLoading && !isAudienceSpecific && (
        <Badge bg="secondary-soft" className="text-secondary">
          Not set separately yet
        </Badge>
      )}
    </div>

    <ButtonGroup>
      {[
        { key: "user", label: "User App" },
        { key: "staff", label: "Staff App" },
      ].map(({ key, label }) => (
        <Button
          key={key}
          variant={audience === key ? "primary" : "outline-primary"}
          onClick={() => audience !== key && onChange(key)}
          disabled={disabled}
        >
          {label}
        </Button>
      ))}
    </ButtonGroup>

    <div className="text-muted small mt-2">
      {audience === "staff"
        ? "These settings reach the staff app only. Users are unaffected."
        : "These settings reach the user app only. Staff are unaffected."}
      {!isLoading && !isAudienceSpecific && (
        <>
          {" "}
          This side has no settings of its own yet, so it is showing the values
          saved before user and staff were separated. Saving here sets them for
          the {audience} app alone.
        </>
      )}
    </div>
  </div>
);

export default AudienceToggle;
