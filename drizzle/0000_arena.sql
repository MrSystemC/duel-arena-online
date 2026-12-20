CREATE TABLE `actions` (
	`id` text PRIMARY KEY NOT NULL,
	`pid` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expiredActions` ON `actions` (`created`);--> statement-breakpoint
CREATE TABLE `audit` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`detail` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `auditTime` ON `audit` (`created`);--> statement-breakpoint
CREATE TABLE `config` (
	`id` text PRIMARY KEY NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL,
	`data` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`pid` text NOT NULL,
	`delta` integer NOT NULL,
	`balance` integer NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`note` text NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `byWallet` ON `ledger` (`pid`,`created`);--> statement-breakpoint
CREATE INDEX `operations` ON `ledger` (`created`);--> statement-breakpoint
CREATE UNIQUE INDEX `movement` ON `ledger` (`pid`,`kind`,`ref`);--> statement-breakpoint
CREATE TABLE `preconditions` (
	`id` text PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notices` (
	`id` text PRIMARY KEY NOT NULL,
	`pid` text NOT NULL,
	`message` text NOT NULL,
	`kind` text NOT NULL,
	`link` text NOT NULL,
	`seen` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `byUser` ON `notices` (`pid`,`created`);--> statement-breakpoint
CREATE INDEX `byRead` ON `notices` (`pid`,`seen`);--> statement-breakpoint
CREATE TABLE `players` (
	`id` text PRIMARY KEY NOT NULL,
	`auth` text NOT NULL,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`face` integer NOT NULL,
	`role` text NOT NULL,
	`ban` text DEFAULT '' NOT NULL,
	`coins` integer DEFAULT 0 NOT NULL,
	`active` text,
	`wins` integer DEFAULT 0 NOT NULL,
	`losses` integer DEFAULT 0 NOT NULL,
	`draws` integer DEFAULT 0 NOT NULL,
	`score` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL,
	`seen` integer NOT NULL,
	`source` text NOT NULL,
	`last_request` integer DEFAULT 0 NOT NULL,
	`last_report` integer DEFAULT 0 NOT NULL,
	`last_room` integer DEFAULT 0 NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL,
	CONSTRAINT "nonnegative" CHECK("players"."coins">=0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `players_auth_unique` ON `players` (`auth`);--> statement-breakpoint
CREATE UNIQUE INDEX `players_slug_unique` ON `players` (`slug`);--> statement-breakpoint
CREATE INDEX `scores` ON `players` (`score`,`wins`);--> statement-breakpoint
CREATE INDEX `recent` ON `players` (`seen`);--> statement-breakpoint
CREATE INDEX `origin` ON `players` (`source`,`created`);--> statement-breakpoint
CREATE INDEX `playerSince` ON `players` (`created`);--> statement-breakpoint
CREATE TABLE `reports` (
	`id` text PRIMARY KEY NOT NULL,
	`pid` text NOT NULL,
	`room` text NOT NULL,
	`opponent` text,
	`note` text NOT NULL,
	`status` text NOT NULL,
	`reply` text DEFAULT '' NOT NULL,
	`actor` text,
	`created` integer NOT NULL,
	`closed` integer DEFAULT 0 NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `openReport` ON `reports` (`status`,`created`);--> statement-breakpoint
CREATE UNIQUE INDEX `oneReport` ON `reports` (`pid`,`room`);--> statement-breakpoint
CREATE TABLE `requests` (
	`id` text PRIMARY KEY NOT NULL,
	`pid` text NOT NULL,
	`amount` integer NOT NULL,
	`paid` integer DEFAULT 0 NOT NULL,
	`note` text NOT NULL,
	`status` text NOT NULL,
	`pending` text,
	`reply` text DEFAULT '' NOT NULL,
	`actor` text,
	`created` integer NOT NULL,
	`closed` integer DEFAULT 0 NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `oneRequest` ON `requests` (`pending`);--> statement-breakpoint
CREATE INDEX `byRequestOwner` ON `requests` (`pid`,`created`);--> statement-breakpoint
CREATE INDEX `pendingRequest` ON `requests` (`status`,`created`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` text PRIMARY KEY NOT NULL,
	`game` text NOT NULL,
	`stake` integer NOT NULL,
	`hidden` integer NOT NULL,
	`bot` integer NOT NULL,
	`a` text NOT NULL,
	`b` text,
	`status` text NOT NULL,
	`data` text NOT NULL,
	`outcome` text,
	`reason` text,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`until` integer NOT NULL,
	`seconds` integer NOT NULL,
	`rev` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `waiting` ON `rooms` (`status`,`hidden`,`game`,`stake`);--> statement-breakpoint
CREATE INDEX `deadline` ON `rooms` (`status`,`until`);--> statement-breakpoint
CREATE INDEX `byHost` ON `rooms` (`a`,`updated`);--> statement-breakpoint
CREATE INDEX `byGuest` ON `rooms` (`b`,`updated`);--> statement-breakpoint
CREATE INDEX `lastGame` ON `rooms` (`updated`);