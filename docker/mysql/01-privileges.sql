-- Runs only on initial creation of the MySQL data volume.
REVOKE ALL PRIVILEGES ON `webhub`.* FROM 'webhubAdmin'@'%';
GRANT SELECT, INSERT, UPDATE, DELETE ON `webhub`.* TO 'webhubAdmin'@'%';
