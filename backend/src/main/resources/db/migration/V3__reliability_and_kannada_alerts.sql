ALTER TABLE users
    ADD COLUMN reliability_score DOUBLE NOT NULL DEFAULT 4.9,
    ADD COLUMN on_time_pickups INT NOT NULL DEFAULT 0,
    ADD COLUMN no_show_count INT NOT NULL DEFAULT 0;

ALTER TABLE pooled_trips
    ADD COLUMN driver_reliability_score DOUBLE NOT NULL DEFAULT 4.9,
    ADD COLUMN spoilage_priority_score INT NOT NULL DEFAULT 1;

ALTER TABLE sms_notifications
    ADD COLUMN kannada_body TEXT;
