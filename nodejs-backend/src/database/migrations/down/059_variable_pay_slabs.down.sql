-- Undo 059: back to the slabs of migration 050 (below 60 pays 0, 60-75 pays 50, 75-90 pays 80, 90 and above pays 100).
UPDATE AppSetting SET SettingValue = '[{"from":0,"to":60,"payout":0},{"from":60,"to":75,"payout":50},{"from":75,"to":90,"payout":80},{"from":90,"to":100,"payout":100},{"from":100,"to":null,"payout":100}]' WHERE SettingKey = 'variablePaySlabs';
