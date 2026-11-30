-- Undo 051_geo_location.sql (drops the stored locations)
DROP INDEX idx_authevent_time ON AuthEvent;
DROP INDEX idx_session_lastseen ON UserSession;
ALTER TABLE AuthEvent DROP COLUMN Latitude, DROP COLUMN Longitude, DROP COLUMN AccuracyM, DROP COLUMN ClientTime, DROP COLUMN ClientTimeZone, DROP COLUMN ClockSkewSec;
ALTER TABLE UserSession DROP COLUMN Latitude, DROP COLUMN Longitude, DROP COLUMN AccuracyM, DROP COLUMN ClientTime, DROP COLUMN ClientTimeZone,
  DROP COLUMN LastSeenAt, DROP COLUMN LastIP, DROP COLUMN LastLatitude, DROP COLUMN LastLongitude, DROP COLUMN LastAccuracyM,
  DROP COLUMN LastClientTime, DROP COLUMN LastClientTimeZone, DROP COLUMN LastClockSkewSec, DROP COLUMN LocationOff, DROP COLUMN LocationOffReason;
DELETE FROM SchemaMigration WHERE Name = '051_geo_location.sql';
