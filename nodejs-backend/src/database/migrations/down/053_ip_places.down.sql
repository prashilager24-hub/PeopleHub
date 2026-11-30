-- Undo 053_ip_places.sql
DROP TABLE IF EXISTS IpPlace;
DELETE FROM SchemaMigration WHERE Name = '053_ip_places.sql';
