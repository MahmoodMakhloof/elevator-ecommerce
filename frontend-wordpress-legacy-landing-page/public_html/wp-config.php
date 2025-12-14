<?php



/**
 * The base configuration for WordPress
 *
 * The wp-config.php creation script uses this file during the installation.
 * You don't have to use the web site, you can copy this file to "wp-config.php"
 * and fill in the values.
 *
 * This file contains the following configurations:
 *
 * * Database settings
 * * Secret keys
 * * Database table prefix
 * * Localized language
 * * ABSPATH
 *
 * @link https://wordpress.org/support/article/editing-wp-config-php/
 *
 * @package WordPress
 */

// ** Database settings - You can get this info from your web host ** //
/** The name of the database for WordPress */
define( 'DB_NAME', 'u949270630_cEhrh' );

/** Database username */
define( 'DB_USER', 'u949270630_HSD8l' );

/** Database password */
define( 'DB_PASSWORD', 'RV3TSCi0iE' );

/** Database hostname */
define( 'DB_HOST', '127.0.0.1' );

/** Database charset to use in creating database tables. */
define( 'DB_CHARSET', 'utf8' );

/** The database collate type. Don't change this if in doubt. */
define( 'DB_COLLATE', '' );

/**#@+
 * Authentication unique keys and salts.
 *
 * Change these to different unique phrases! You can generate these using
 * the {@link https://api.wordpress.org/secret-key/1.1/salt/ WordPress.org secret-key service}.
 *
 * You can change these at any point in time to invalidate all existing cookies.
 * This will force all users to have to log in again.
 *
 * @since 2.6.0
 */
define( 'AUTH_KEY',          '*T/M:BAt~i&(YY5%93D:eIu(!jLz_<?q=w8pVq>xEkdm{^)8z:cy.Q8hP<:%@ME6' );
define( 'SECURE_AUTH_KEY',   '&U>]v~xH2vLF4?zYFYDW--ipg|q>d4au>ui]FJ>>sOkjWqN%r4C@n{nQXo& [aN9' );
define( 'LOGGED_IN_KEY',     'SeG4NJA3ac}QWM10fbn$pS>THQO6Kh.Ft1F*q:9S=EQV+[tR{SaN2vQH3T)lui8l' );
define( 'NONCE_KEY',         'SfYb(6yszN7(x]3+eyOX}[b/XKFf!%O2-&9xs|YIbi$[_`u3e)cN7@6>9+3kZ4Hm' );
define( 'AUTH_SALT',         ' +<f);gX8%U4nz(k`331g75dQ8Wk}]V/6.pQ!WhMpDy2.xAE4$s;(Buz1Aou9:]I' );
define( 'SECURE_AUTH_SALT',  '${ c)hx0O:}/3!;#Jrj+R};Ea.==8@vys@|/EP``Ab<JP]|%^6IdFkmu}lU[3{?}' );
define( 'LOGGED_IN_SALT',    '%bREkPX:fS}v-LF8Iz3*aj1lv[-KV!Z)!~N7Gi6tD`vphB6jbg((sy!W|%zMLX75' );
define( 'NONCE_SALT',        '+LZc`fZnkgg9u8Y$xU,Ici5@T=>~q@JoFWtAy*)w/>lxZ]/fC4<d,IPds]hZ~|&9' );
define( 'WP_CACHE_KEY_SALT', '%1&]/^di7I,, sx9d*WON-G:FV<I5i)T5@zGJ*,buax?5fnX^=yT?82V.v7L`bLc' );


/**#@-*/

/**
 * WordPress database table prefix.
 *
 * You can have multiple installations in one database if you give each
 * a unique prefix. Only numbers, letters, and underscores please!
 */
$table_prefix = 'wp_';


/* Add any custom values between this line and the "stop editing" line. */



/**
 * For developers: WordPress debugging mode.
 *
 * Change this to true to enable the display of notices during development.
 * It is strongly recommended that plugin and theme developers use WP_DEBUG
 * in their development environments.
 *
 * For information on other constants that can be used for debugging,
 * visit the documentation.
 *
 * @link https://wordpress.org/support/article/debugging-in-wordpress/
 */
if ( ! defined( 'WP_DEBUG' ) ) {
	define( 'WP_DEBUG', false );
}

define( 'FS_METHOD', 'direct' );
define( 'COOKIEHASH', '0ce2112f3a066d783d02b8451cce2cb2' );
define( 'WP_AUTO_UPDATE_CORE', 'minor' );
/* That's all, stop editing! Happy publishing. */

/** Absolute path to the WordPress directory. */
if ( ! defined( 'ABSPATH' ) ) {
	define( 'ABSPATH', __DIR__ . '/' );
}

/** Sets up WordPress vars and included files. */
require_once ABSPATH . 'wp-settings.php';
