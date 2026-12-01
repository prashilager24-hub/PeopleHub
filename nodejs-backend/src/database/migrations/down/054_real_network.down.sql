-- Undo 054_real_network.sql
ALTER TABLE AuthEvent DROP COLUMN NetworkIP;
ALTER TABLE UserSession DROP COLUMN NetworkIP, DROP COLUMN LastNetworkIP;
ALTER TABLE IpPlace DROP COLUMN TimeZone;
DELETE FROM SchemaMigration WHERE Name = '054_real_network.sql';
