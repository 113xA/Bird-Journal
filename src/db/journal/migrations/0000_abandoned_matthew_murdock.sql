CREATE TABLE `badge_award` (
	`badge_id` text PRIMARY KEY NOT NULL,
	`awarded_at` text NOT NULL,
	`observation_id` text
);
--> statement-breakpoint
CREATE TABLE `import_batch` (
	`id` text PRIMARY KEY NOT NULL,
	`origin` text NOT NULL,
	`file_name` text NOT NULL,
	`imported_at` text NOT NULL,
	`rows` integer NOT NULL,
	`matched` integer NOT NULL,
	`duplicates` integer NOT NULL,
	`unmatched` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `name_mapping` (
	`origin` text NOT NULL,
	`raw_name` text NOT NULL,
	`taxon_id` text NOT NULL,
	PRIMARY KEY(`origin`, `raw_name`)
);
--> statement-breakpoint
CREATE TABLE `observation` (
	`id` text PRIMARY KEY NOT NULL,
	`taxon_id` text,
	`taxon_raw` text,
	`observed_at` text NOT NULL,
	`lat` real,
	`lon` real,
	`accuracy_m` real,
	`site_id` text,
	`continent_id` text,
	`country_id` text,
	`admin1_id` text,
	`admin2_id` text,
	`count` integer,
	`count_present` integer DEFAULT false NOT NULL,
	`sex` text,
	`age` text,
	`breeding_code` text,
	`behavior` text,
	`notes` text,
	`certainty` text DEFAULT 'certain' NOT NULL,
	`heard_only` integer DEFAULT false NOT NULL,
	`is_escape` integer DEFAULT false NOT NULL,
	`origin` text DEFAULT 'app' NOT NULL,
	`external_id` text,
	`import_batch_id` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`site_id`) REFERENCES `site`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `observation_taxon` ON `observation` (`taxon_id`);--> statement-breakpoint
CREATE INDEX `observation_date` ON `observation` (`observed_at`);--> statement-breakpoint
CREATE INDEX `observation_country` ON `observation` (`country_id`);--> statement-breakpoint
CREATE INDEX `observation_external` ON `observation` (`origin`,`external_id`);--> statement-breakpoint
CREATE TABLE `photo` (
	`id` text PRIMARY KEY NOT NULL,
	`observation_id` text NOT NULL,
	`uri` text NOT NULL,
	`width` integer,
	`height` integer,
	`created_at` text NOT NULL,
	FOREIGN KEY (`observation_id`) REFERENCES `observation`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `site` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lon` real NOT NULL,
	`radius_m` integer DEFAULT 200 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text
);
