-- Place names for locations ("Bengaluru, KA, India"), worked out on the server from the coordinates (reverse
-- geocoding) and cached per ~100 m square, so each place is looked up once.
CREATE TABLE IF NOT EXISTS GeoPlace (
  LatKey DECIMAL(7,3) NOT NULL,
  LngKey DECIMAL(7,3) NOT NULL,
  Place VARCHAR(160) NULL,              -- NULL = looked up, nothing found
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (LatKey, LngKey)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE AuthEvent ADD COLUMN PlaceName VARCHAR(160) NULL;
ALTER TABLE UserSession
  ADD COLUMN PlaceName VARCHAR(160) NULL,
  ADD COLUMN LastPlaceName VARCHAR(160) NULL;
