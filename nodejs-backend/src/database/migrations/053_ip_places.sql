-- Where an IP address is (city, region, country) and whose network it is (internet provider / company / VPN host),
-- looked up on the server once per IP and kept here for 30 days. Shown under the IP in Active logs and User Locations.
CREATE TABLE IF NOT EXISTS IpPlace (
  IP VARCHAR(64) NOT NULL,
  Place VARCHAR(160) NULL,
  Org VARCHAR(160) NULL,
  Latitude DECIMAL(9,6) NULL,
  Longitude DECIMAL(9,6) NULL,
  CheckedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (IP)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
