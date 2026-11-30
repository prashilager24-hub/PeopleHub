-- Geo location (2026-11-30): every sign-in needs the browser's location. Stored with each sign-in event and session:
-- coordinates + accuracy, the device's own time and time zone, and how far the device clock is from the server's.
-- While signed in, the app reports the location every few minutes (UserSession.Last*), so Admin → User Locations can
-- show who is online and where, and Location off / on / changed events are logged.

ALTER TABLE AuthEvent
  ADD COLUMN Latitude DECIMAL(9,6) NULL,
  ADD COLUMN Longitude DECIMAL(9,6) NULL,
  ADD COLUMN AccuracyM INT NULL,
  ADD COLUMN ClientTime VARCHAR(40) NULL,
  ADD COLUMN ClientTimeZone VARCHAR(64) NULL,
  ADD COLUMN ClockSkewSec INT NULL;

ALTER TABLE UserSession
  ADD COLUMN Latitude DECIMAL(9,6) NULL,
  ADD COLUMN Longitude DECIMAL(9,6) NULL,
  ADD COLUMN AccuracyM INT NULL,
  ADD COLUMN ClientTime VARCHAR(40) NULL,
  ADD COLUMN ClientTimeZone VARCHAR(64) NULL,
  ADD COLUMN LastSeenAt DATETIME NULL,
  ADD COLUMN LastIP VARCHAR(64) NULL,
  ADD COLUMN LastLatitude DECIMAL(9,6) NULL,
  ADD COLUMN LastLongitude DECIMAL(9,6) NULL,
  ADD COLUMN LastAccuracyM INT NULL,
  ADD COLUMN LastClientTime VARCHAR(40) NULL,
  ADD COLUMN LastClientTimeZone VARCHAR(64) NULL,
  ADD COLUMN LastClockSkewSec INT NULL,
  ADD COLUMN LocationOff TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN LocationOffReason VARCHAR(20) NULL;

CREATE INDEX idx_authevent_time ON AuthEvent (CreatedAt);
CREATE INDEX idx_session_lastseen ON UserSession (LastSeenAt);
