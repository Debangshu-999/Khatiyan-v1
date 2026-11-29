-- A changed attendance window waits for the next night once tonight's has opened (user, 2026-11-15).
-- Until window_effective_from, the previous window keeps running tonight's attendance.
ALTER TABLE tenancy.roll_call_settings
    ADD COLUMN previous_window_start_minute INTEGER,
    ADD COLUMN previous_window_end_minute INTEGER,
    ADD COLUMN window_effective_from DATE;
