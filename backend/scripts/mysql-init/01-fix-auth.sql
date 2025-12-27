-- Fix authentication plugin for existing user
ALTER USER IF EXISTS 'elevator'@'%' IDENTIFIED WITH mysql_native_password BY 'fdsajkl;';
FLUSH PRIVILEGES;
