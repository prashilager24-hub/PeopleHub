-- Undo 052_geo_place_names.sql
ALTER TABLE AuthEvent DROP COLUMN PlaceName;
ALTER TABLE UserSession DROP COLUMN PlaceName, DROP COLUMN LastPlaceName;
DROP TABLE IF EXISTS GeoPlace;
DELETE FROM SchemaMigration WHERE Name = '052_geo_place_names.sql';
