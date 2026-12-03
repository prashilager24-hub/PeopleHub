-- Variable Pay policy (user's decision 2026-12-02): below 40% pays 0; 40-50% pays 40%; then each 10 points pays the band's
-- lower end (50-60 pays 50 ... 90-100 pays 90); 100% and above pays 100% (also above 120%, where Performance Bonus can be
-- appealed too). Replaces the saved slabs. Variable pay already appealed or approved keeps its saved amount.
-- eight slabs no longer fit in 255 characters
ALTER TABLE AppSetting MODIFY SettingValue VARCHAR(1000) NOT NULL;
INSERT INTO AppSetting (SettingKey, SettingValue) VALUES ('variablePaySlabs', '[{"from":0,"to":40,"payout":0},{"from":40,"to":50,"payout":40},{"from":50,"to":60,"payout":50},{"from":60,"to":70,"payout":60},{"from":70,"to":80,"payout":70},{"from":80,"to":90,"payout":80},{"from":90,"to":100,"payout":90},{"from":100,"to":null,"payout":100}]')
ON DUPLICATE KEY UPDATE SettingValue = VALUES(SettingValue);
