-- Where people really connect from, even with a VPN (2026-11-30):
--  - NetworkIP: the public IP the browser itself reports through WebRTC (STUN). Many VPN extensions / proxies do not
--    route this, so it is the real internet connection when it differs from the request IP (the VPN's).
--  - IpPlace.TimeZone: the IP's time zone, compared with the device's own time zone to spot a VPN / proxy.
ALTER TABLE AuthEvent ADD COLUMN NetworkIP VARCHAR(64) NULL;
ALTER TABLE UserSession
  ADD COLUMN NetworkIP VARCHAR(64) NULL,
  ADD COLUMN LastNetworkIP VARCHAR(64) NULL;
ALTER TABLE IpPlace ADD COLUMN TimeZone VARCHAR(64) NULL;
-- look every cached IP up again so it gets its time zone
UPDATE IpPlace SET CheckedAt = '2000-01-01 00:00:00';
