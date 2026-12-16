CREATE TABLE `goal` (
	`id` text PRIMARY KEY NOT NULL,
	`target` integer NOT NULL,
	`year` integer,
	`region_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
