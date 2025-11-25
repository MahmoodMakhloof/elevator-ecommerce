-- MySQL dump 10.13  Distrib 9.5.0, for macos15.7 (arm64)
--
-- Host: localhost    Database: elevator_marketplace
-- ------------------------------------------------------
-- Server version	9.5.0

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
SET @MYSQLDUMP_TEMP_LOG_BIN = @@SESSION.SQL_LOG_BIN;
SET @@SESSION.SQL_LOG_BIN= 0;

--
-- GTID state at the beginning of the backup 
--

SET @@GLOBAL.GTID_PURGED=/*!80000 '+'*/ 'c47621b6-c24c-11f0-8e4a-938d0a8a9652:1-5532';

--
-- Table structure for table `_prisma_migrations`
--

DROP TABLE IF EXISTS `_prisma_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `_prisma_migrations` (
  `id` varchar(36) COLLATE utf8mb4_unicode_ci NOT NULL,
  `checksum` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  `finished_at` datetime(3) DEFAULT NULL,
  `migration_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `logs` text COLLATE utf8mb4_unicode_ci,
  `rolled_back_at` datetime(3) DEFAULT NULL,
  `started_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `applied_steps_count` int unsigned NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `_prisma_migrations`
--

LOCK TABLES `_prisma_migrations` WRITE;
/*!40000 ALTER TABLE `_prisma_migrations` DISABLE KEYS */;
INSERT INTO `_prisma_migrations` VALUES ('12eb3cb3-966a-49d5-8596-6c979aa1dc3f','e975fb05eba04fa143b0ba45badcfcd8d82a71b903dbcc0add8dcc6650a99625','2025-11-24 18:16:10.790','20251124172446_add_order_assignment_timeout',NULL,NULL,'2025-11-24 18:16:10.756',1),('19d12070-c664-4534-9e56-075b0583eece','c9846949843a481fb65e126562e2217348d199c920c76bdeca824758ab59e609','2025-11-24 18:16:10.206','20251115220727_',NULL,NULL,'2025-11-24 18:16:09.358',1),('4539e4e8-0b88-4d2f-becf-1769b24461e5','7c21e2ee1ecb8e8827784c718c39afa45180927f64a19c422cdac4a772550976','2025-11-24 18:16:10.274','20251118194615_add_webhook_events',NULL,NULL,'2025-11-24 18:16:10.269',1),('55dff0a9-83e3-4612-834e-09d7a9666171','36042b2e73d70d2e2f72fd845f3630ef81c9ad18942a7db91f5454b23c10500b','2025-11-24 18:16:10.709','20251123171629_add_item_management_system',NULL,NULL,'2025-11-24 18:16:10.619',1),('609a4992-713d-44b2-a1db-e1db4aa98804','86f02d5366625b7b0d0c6378a15fc4d920d1c04a353666ed853ab065017a732f','2025-11-24 18:16:10.397','20251120003405_add_banners',NULL,NULL,'2025-11-24 18:16:10.392',1),('61950f67-19f2-45c2-968d-6711942a804e','99c01ce6a493e13fd25ff6be090ce200bead6e942f2879e41b495c47f4d9cd8e','2025-11-24 18:16:10.546','20251120211122_',NULL,NULL,'2025-11-24 18:16:10.414',1),('624e6e25-aaca-42cd-9a2d-5a10f2760bdf','890541f3c84c0e840d9162917accf846fa88422cb1eab9496087006cd0de781f','2025-11-24 18:16:10.748','20251123225554_bom_pattern_item_selection_rules',NULL,NULL,'2025-11-24 18:16:10.716',1),('7cd9a8a0-abdd-4e50-869a-0515c91c0a6c','a99121e8fcf92a87edf5f01c91f08ee9bc68d383be66bc6c5711afb9329b686f','2025-11-24 18:16:10.413','20251120005527_add_deposit_fields_to_order',NULL,NULL,'2025-11-24 18:16:10.400',1),('8011bb71-fb24-4f63-ac89-ecf6318ce48c','867eabb1438c83bff3f500a417f20955db4784828330ca7a4081f66c3b8ac078','2025-11-24 18:16:10.269','20251118185955_add_trader_relation_to_orders',NULL,NULL,'2025-11-24 18:16:10.224',1),('a785aa76-2d5a-40b9-87b3-bedf9dd55ff1','122d743a0403e77ad7e0ed9447f5b8826f2fbdbc55612d936eff004dd13c2eec','2025-11-24 18:16:10.399','20251120003445_add_partial_payment_to_orders',NULL,NULL,'2025-11-24 18:16:10.398',1),('bb220802-bb9b-4cf2-aa65-cfe9a53b52fa','792cd2fc10224d9611ae106f57eed15deaa4c97db2a01280743a34b1d4da8f3a','2025-11-24 18:16:10.714','20251123204506_add_system_settings',NULL,NULL,'2025-11-24 18:16:10.710',1),('ca656de0-bab2-4650-8411-96c68f3e6f54','7b34bffeeddc3ccb30e2d8fc66a0d1da3cf85e41f6745c7bafbb2c040a28bde9','2025-11-24 18:16:10.391','20251120000607_add_activity_logs',NULL,NULL,'2025-11-24 18:16:10.336',1),('cb5ed92e-050e-4cec-bf0d-a4539a4e1139','11bf668c15d9e2458bb195c9aebc81eba2144e1b798f58f8fe429cdd58bd56ed','2025-11-24 18:16:10.618','20251121110345_',NULL,NULL,'2025-11-24 18:16:10.546',1),('e3d766a8-9c77-44e1-a52e-41496fb3d476','363a76ac9f4c8445e2ffcf9870134a2367c151f9c4cf6894324a022fc278aee7','2025-11-24 18:16:10.755','20251124171315_add_supplier_fields',NULL,NULL,'2025-11-24 18:16:10.748',1),('eb5cb10f-c6f3-4e0d-9f58-1fc4365e9a4f','122d743a0403e77ad7e0ed9447f5b8826f2fbdbc55612d936eff004dd13c2eec','2025-11-24 18:16:10.716','20251123204746_add_system_settings',NULL,NULL,'2025-11-24 18:16:10.715',1),('f0614f4c-3694-46ae-b34f-6a864faf58dc','8f2b6d6c8af60a3759c60d31719f6deeabaae8d6d58b99d8bffab1c7aee93e1b','2025-11-24 18:16:10.290','20251119212117_add_description_ar_to_trader_profile',NULL,NULL,'2025-11-24 18:16:10.274',1),('f53bf7da-da28-4f98-b507-9c40d45ecc61','f953cf61220946b57bad3654490c4b37097166ec465159d27af5165d2bce5fa5','2025-11-24 18:16:10.223','20251118182931_add_support_tickets',NULL,NULL,'2025-11-24 18:16:10.206',1),('f94261ef-6411-46b5-9cd4-d95de5b23cbb','7512684ef12b53053c78f0e3e84b7984edb190d441e3d1c4bf942f892c3a5040','2025-11-24 18:16:10.336','20251119235816_add_notifications',NULL,NULL,'2025-11-24 18:16:10.290',1);
/*!40000 ALTER TABLE `_prisma_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `activity_logs`
--

DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_logs` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `traderId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type` enum('ORDER_CREATED','ORDER_UPDATED','ORDER_STATUS_CHANGED','ORDER_DELETED','PRODUCT_CREATED','PRODUCT_UPDATED','PRODUCT_DELETED','USER_CREATED','USER_UPDATED','USER_DELETED','USER_STATUS_CHANGED','TRADER_CREATED','TRADER_UPDATED','TRADER_DELETED','TRADER_STATUS_CHANGED','CATEGORY_CREATED','CATEGORY_UPDATED','CATEGORY_DELETED','SUPPORT_TICKET_CREATED','SUPPORT_TICKET_UPDATED','PAYMENT_PROCESSED','LOGIN','LOGOUT','SYSTEM_EVENT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityType` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `entityId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `action` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `metadata` json DEFAULT NULL,
  `ipAddress` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `userAgent` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `activity_logs_userId_idx` (`userId`),
  KEY `activity_logs_traderId_idx` (`traderId`),
  KEY `activity_logs_type_idx` (`type`),
  KEY `activity_logs_entityType_idx` (`entityType`),
  KEY `activity_logs_entityId_idx` (`entityId`),
  KEY `activity_logs_createdAt_idx` (`createdAt`),
  CONSTRAINT `activity_logs_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `activity_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `activity_logs`
--

LOCK TABLES `activity_logs` WRITE;
/*!40000 ALTER TABLE `activity_logs` DISABLE KEYS */;
/*!40000 ALTER TABLE `activity_logs` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `addresses`
--

DROP TABLE IF EXISTS `addresses`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `addresses` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `label` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `street` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `city` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `governorate` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `zipCode` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `country` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Egypt',
  `phone` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isDefault` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `addresses_userId_idx` (`userId`),
  CONSTRAINT `addresses_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `addresses`
--

LOCK TABLES `addresses` WRITE;
/*!40000 ALTER TABLE `addresses` DISABLE KEYS */;
/*!40000 ALTER TABLE `addresses` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `banners`
--

DROP TABLE IF EXISTS `banners`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `banners` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `titleAr` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `descriptionAr` text COLLATE utf8mb4_unicode_ci,
  `image` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `link` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `order` int NOT NULL DEFAULT '0',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `banners_isActive_idx` (`isActive`),
  KEY `banners_order_idx` (`order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `banners`
--

LOCK TABLES `banners` WRITE;
/*!40000 ALTER TABLE `banners` DISABLE KEYS */;
/*!40000 ALTER TABLE `banners` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bom_items`
--

DROP TABLE IF EXISTS `bom_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bom_items` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `projectId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `specId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` enum('DOOR','MACHINE','CONTROLLER','RAIL','CABLE','ACCESSORY') COLLATE utf8mb4_unicode_ci NOT NULL,
  `productRole` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` int NOT NULL,
  `unit` enum('PCS','SET','M','KG') COLLATE utf8mb4_unicode_ci NOT NULL,
  `requiredAttributes` json DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `itemId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `bom_items_projectId_idx` (`projectId`),
  KEY `bom_items_specId_idx` (`specId`),
  KEY `bom_items_category_idx` (`category`),
  KEY `bom_items_itemId_idx` (`itemId`),
  CONSTRAINT `bom_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `bom_items_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `bom_items_specId_fkey` FOREIGN KEY (`specId`) REFERENCES `project_specifications` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bom_items`
--

LOCK TABLES `bom_items` WRITE;
/*!40000 ALTER TABLE `bom_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `bom_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bom_pattern_items`
--

DROP TABLE IF EXISTS `bom_pattern_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bom_pattern_items` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `patternId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bomCategory` enum('DOOR','MACHINE','CONTROLLER','RAIL','CABLE','ACCESSORY') COLLATE utf8mb4_unicode_ci NOT NULL,
  `productRole` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantityFormula` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `unit` enum('PCS','SET','M','KG') COLLATE utf8mb4_unicode_ci NOT NULL,
  `requiredAttributes` json DEFAULT NULL,
  `categoryId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `attributesFormula` json DEFAULT NULL,
  `label` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sortOrder` int NOT NULL DEFAULT '0',
  `itemSelectionRules` json DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `bom_pattern_items_patternId_idx` (`patternId`),
  KEY `bom_pattern_items_bomCategory_idx` (`bomCategory`),
  KEY `bom_pattern_items_categoryId_idx` (`categoryId`),
  CONSTRAINT `bom_pattern_items_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `bom_pattern_items_patternId_fkey` FOREIGN KEY (`patternId`) REFERENCES `bom_patterns` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bom_pattern_items`
--

LOCK TABLES `bom_pattern_items` WRITE;
/*!40000 ALTER TABLE `bom_pattern_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `bom_pattern_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `bom_patterns`
--

DROP TABLE IF EXISTS `bom_patterns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bom_patterns` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `priority` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `bom_patterns_isActive_idx` (`isActive`),
  KEY `bom_patterns_priority_idx` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `bom_patterns`
--

LOCK TABLES `bom_patterns` WRITE;
/*!40000 ALTER TABLE `bom_patterns` DISABLE KEYS */;
/*!40000 ALTER TABLE `bom_patterns` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `categories`
--

DROP TABLE IF EXISTS `categories`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `categories` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nameAr` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `slug` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `descriptionAr` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `image` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `parentId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `order` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `categories_slug_key` (`slug`),
  KEY `categories_slug_idx` (`slug`),
  KEY `categories_parentId_idx` (`parentId`),
  CONSTRAINT `categories_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `categories` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `categories`
--

LOCK TABLES `categories` WRITE;
/*!40000 ALTER TABLE `categories` DISABLE KEYS */;
INSERT INTO `categories` VALUES ('10da8c62-3ce9-4496-8561-4ec9af87b569','Doors','أبواب','doors','Elevator doors and accessories',NULL,NULL,NULL,1,0,'2025-11-24 19:47:04.761','2025-11-24 19:47:04.761'),('4c8672c0-cbd6-4cef-b62a-ed6dd5ea8bc5','Motors','محركات','motors','Elevator motors and components',NULL,NULL,NULL,1,0,'2025-11-24 19:47:04.761','2025-11-24 19:47:04.761'),('6d99efab-6500-47e5-9535-35ea05b57c86','Control Panels','لوحات التحكم','control-panels','Control panels and electronic components',NULL,NULL,NULL,1,0,'2025-11-24 19:47:04.761','2025-11-24 19:47:04.761'),('7c1bef39-c27e-4c5b-8f75-7e74fda0b3da','Cables','كابلات','cables','Steel cables and ropes',NULL,NULL,NULL,1,0,'2025-11-24 19:47:04.761','2025-11-24 19:47:04.761');
/*!40000 ALTER TABLE `categories` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `favorites`
--

DROP TABLE IF EXISTS `favorites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `favorites` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `productId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `favorites_userId_productId_key` (`userId`,`productId`),
  KEY `favorites_userId_idx` (`userId`),
  KEY `favorites_productId_idx` (`productId`),
  CONSTRAINT `favorites_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `favorites_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `favorites`
--

LOCK TABLES `favorites` WRITE;
/*!40000 ALTER TABLE `favorites` DISABLE KEYS */;
/*!40000 ALTER TABLE `favorites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `items`
--

DROP TABLE IF EXISTS `items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `items` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nameAr` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `descriptionAr` text COLLATE utf8mb4_unicode_ci,
  `categoryId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `brand` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `specifications` json DEFAULT NULL,
  `images` json DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `items_categoryId_idx` (`categoryId`),
  KEY `items_name_idx` (`name`),
  CONSTRAINT `items_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `items`
--

LOCK TABLES `items` WRITE;
/*!40000 ALTER TABLE `items` DISABLE KEYS */;
/*!40000 ALTER TABLE `items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `notifications`
--

DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `traderId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `type` enum('ORDER_CREATED','ORDER_STATUS_CHANGED','ORDER_CANCELLED','SUPPORT_TICKET_CREATED','SUPPORT_TICKET_UPDATED','PRODUCT_LOW_STOCK','PAYMENT_RECEIVED','SYSTEM_ALERT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `link` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `read` tinyint(1) NOT NULL DEFAULT '0',
  `metadata` json DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `readAt` datetime(3) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `notifications_userId_idx` (`userId`),
  KEY `notifications_traderId_idx` (`traderId`),
  KEY `notifications_read_idx` (`read`),
  KEY `notifications_type_idx` (`type`),
  KEY `notifications_createdAt_idx` (`createdAt`),
  CONSTRAINT `notifications_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `notifications_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `notifications`
--

LOCK TABLES `notifications` WRITE;
/*!40000 ALTER TABLE `notifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `notifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_assignments`
--

DROP TABLE IF EXISTS `order_assignments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_assignments` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `orderId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `itemId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `supplierId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `supplierScore` double NOT NULL DEFAULT '0',
  `attemptOrder` int NOT NULL DEFAULT '1',
  `status` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `assignedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `respondedAt` datetime(3) DEFAULT NULL,
  `timeoutAt` datetime(3) NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `order_assignments_orderId_idx` (`orderId`),
  KEY `order_assignments_supplierId_idx` (`supplierId`),
  KEY `order_assignments_status_idx` (`status`),
  KEY `order_assignments_timeoutAt_idx` (`timeoutAt`),
  KEY `order_assignments_itemId_fkey` (`itemId`),
  CONSTRAINT `order_assignments_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `order_assignments_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `order_assignments_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_assignments`
--

LOCK TABLES `order_assignments` WRITE;
/*!40000 ALTER TABLE `order_assignments` DISABLE KEYS */;
/*!40000 ALTER TABLE `order_assignments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `order_items`
--

DROP TABLE IF EXISTS `order_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `order_items` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `orderId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `productId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `quantity` int NOT NULL,
  `price` double NOT NULL,
  `subtotal` double NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `adminMargin` double DEFAULT NULL,
  `internalSupplierPrice` double DEFAULT NULL,
  `itemId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `order_items_orderId_idx` (`orderId`),
  KEY `order_items_productId_idx` (`productId`),
  KEY `order_items_itemId_idx` (`itemId`),
  CONSTRAINT `order_items_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `order_items_orderId_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `order_items_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `order_items`
--

LOCK TABLES `order_items` WRITE;
/*!40000 ALTER TABLE `order_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `order_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `orders`
--

DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `orderNumber` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('PENDING','CONFIRMED','SHIPPED','DELIVERED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `paymentStatus` enum('PENDING','PAID','FAILED','REFUNDED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'PENDING',
  `paymentMethod` enum('CASH_ON_DELIVERY','BANK_TRANSFER','MOBILE_WALLET','CARD') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `total` double NOT NULL,
  `currency` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `shippingCost` double NOT NULL DEFAULT '0',
  `tax` double NOT NULL DEFAULT '0',
  `notes` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `shippingAddress` json DEFAULT NULL,
  `billingAddress` json DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `traderId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `depositAmount` double DEFAULT NULL,
  `depositPaid` tinyint(1) NOT NULL DEFAULT '0',
  `adminMargin` double DEFAULT NULL,
  `internalSupplierPrice` double DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `orders_orderNumber_key` (`orderNumber`),
  KEY `orders_userId_idx` (`userId`),
  KEY `orders_status_idx` (`status`),
  KEY `orders_orderNumber_idx` (`orderNumber`),
  KEY `orders_traderId_idx` (`traderId`),
  CONSTRAINT `orders_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `orders_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `orders`
--

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pricing_rules`
--

DROP TABLE IF EXISTS `pricing_rules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `pricing_rules` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `ruleType` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `config` json NOT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `priority` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `pricing_rules_isActive_idx` (`isActive`),
  KEY `pricing_rules_priority_idx` (`priority`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pricing_rules`
--

LOCK TABLES `pricing_rules` WRITE;
/*!40000 ALTER TABLE `pricing_rules` DISABLE KEYS */;
/*!40000 ALTER TABLE `pricing_rules` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `product_images`
--

DROP TABLE IF EXISTS `product_images`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `product_images` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `productId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `url` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `alt` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `order` int NOT NULL DEFAULT '0',
  `isPrimary` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `product_images_productId_idx` (`productId`),
  CONSTRAINT `product_images_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `product_images`
--

LOCK TABLES `product_images` WRITE;
/*!40000 ALTER TABLE `product_images` DISABLE KEYS */;
/*!40000 ALTER TABLE `product_images` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `products`
--

DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `products` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `nameAr` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `descriptionAr` text COLLATE utf8mb4_unicode_ci,
  `price` double NOT NULL,
  `currency` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `stock` int NOT NULL DEFAULT '0',
  `sku` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `brand` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `model` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `categoryId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `traderId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `isFeatured` tinyint(1) NOT NULL DEFAULT '0',
  `rating` double NOT NULL DEFAULT '0',
  `numReviews` int NOT NULL DEFAULT '0',
  `viewCount` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `attributes` json DEFAULT NULL,
  `leadTimeDays` int NOT NULL DEFAULT '0',
  `supplierId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `products_sku_key` (`sku`),
  KEY `products_categoryId_idx` (`categoryId`),
  KEY `products_traderId_idx` (`traderId`),
  KEY `products_isActive_idx` (`isActive`),
  KEY `products_isFeatured_idx` (`isFeatured`),
  KEY `products_sku_idx` (`sku`),
  KEY `products_name_idx` (`name`),
  KEY `products_supplierId_idx` (`supplierId`),
  CONSTRAINT `products_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `categories` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `products_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `products`
--

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `project_specifications`
--

DROP TABLE IF EXISTS `project_specifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `project_specifications` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `projectId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `elevatorIndex` int NOT NULL,
  `capacityKg` int NOT NULL,
  `speedMps` double NOT NULL,
  `stops` int NOT NULL,
  `doorType` enum('SEMI_AUTOMATIC','AUTOMATIC') COLLATE utf8mb4_unicode_ci NOT NULL,
  `doorOriginPreference` enum('EGYPT','TURKEY','CHINA','EUROPE','ITALY','OTHER') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `machineType` enum('GEARED','GEARLESS') COLLATE utf8mb4_unicode_ci NOT NULL,
  `machineOriginPreference` enum('EGYPT','TURKEY','CHINA','EUROPE','ITALY','OTHER') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `controlType` enum('PLC','MICROPROCESSOR') COLLATE utf8mb4_unicode_ci NOT NULL,
  `features` json DEFAULT NULL,
  `cabinType` enum('STAINLESS','WOOD','CUSTOM') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `project_specifications_projectId_idx` (`projectId`),
  CONSTRAINT `project_specifications_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `project_specifications`
--

LOCK TABLES `project_specifications` WRITE;
/*!40000 ALTER TABLE `project_specifications` DISABLE KEYS */;
/*!40000 ALTER TABLE `project_specifications` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `projects`
--

DROP TABLE IF EXISTS `projects`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `projects` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `installerId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `buildingsCount` int NOT NULL,
  `floorsPerBuilding` int NOT NULL,
  `elevatorsCount` int NOT NULL,
  `status` enum('DRAFT','PENDING_QUOTES','QUOTED','ORDERED','CANCELLED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'DRAFT',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `patternId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `projects_installerId_idx` (`installerId`),
  KEY `projects_status_idx` (`status`),
  KEY `projects_patternId_idx` (`patternId`),
  CONSTRAINT `projects_installerId_fkey` FOREIGN KEY (`installerId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT `projects_patternId_fkey` FOREIGN KEY (`patternId`) REFERENCES `bom_patterns` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `projects`
--

LOCK TABLES `projects` WRITE;
/*!40000 ALTER TABLE `projects` DISABLE KEYS */;
/*!40000 ALTER TABLE `projects` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `reviews`
--

DROP TABLE IF EXISTS `reviews`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reviews` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `productId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `traderId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `rating` int NOT NULL,
  `comment` text COLLATE utf8mb4_unicode_ci,
  `isVerified` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `reviews_userId_idx` (`userId`),
  KEY `reviews_productId_idx` (`productId`),
  KEY `reviews_traderId_idx` (`traderId`),
  CONSTRAINT `reviews_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `reviews_traderId_fkey` FOREIGN KEY (`traderId`) REFERENCES `trader_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `reviews_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `reviews`
--

LOCK TABLES `reviews` WRITE;
/*!40000 ALTER TABLE `reviews` DISABLE KEYS */;
/*!40000 ALTER TABLE `reviews` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_listings`
--

DROP TABLE IF EXISTS `supplier_listings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_listings` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `itemId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `supplierId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `minPrice` double NOT NULL,
  `maxPrice` double NOT NULL,
  `stock` int NOT NULL DEFAULT '0',
  `leadTimeDays` int NOT NULL DEFAULT '0',
  `status` enum('ACTIVE','INACTIVE') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ACTIVE',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `reliabilityScore` int NOT NULL DEFAULT '80',
  `returnRate` double NOT NULL DEFAULT '0',
  `supplierScore` double NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_listings_itemId_supplierId_key` (`itemId`,`supplierId`),
  KEY `supplier_listings_itemId_idx` (`itemId`),
  KEY `supplier_listings_supplierId_idx` (`supplierId`),
  KEY `supplier_listings_status_idx` (`status`),
  CONSTRAINT `supplier_listings_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `items` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `supplier_listings_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_listings`
--

LOCK TABLES `supplier_listings` WRITE;
/*!40000 ALTER TABLE `supplier_listings` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_listings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_offer_items`
--

DROP TABLE IF EXISTS `supplier_offer_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_offer_items` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `offerId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `bomItemId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `productId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `matchedScore` double NOT NULL,
  `quantity` int NOT NULL,
  `unitPrice` double NOT NULL,
  `totalPrice` double NOT NULL,
  PRIMARY KEY (`id`),
  KEY `supplier_offer_items_offerId_idx` (`offerId`),
  KEY `supplier_offer_items_bomItemId_idx` (`bomItemId`),
  KEY `supplier_offer_items_productId_idx` (`productId`),
  CONSTRAINT `supplier_offer_items_bomItemId_fkey` FOREIGN KEY (`bomItemId`) REFERENCES `bom_items` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `supplier_offer_items_offerId_fkey` FOREIGN KEY (`offerId`) REFERENCES `supplier_offers` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `supplier_offer_items_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `products` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_offer_items`
--

LOCK TABLES `supplier_offer_items` WRITE;
/*!40000 ALTER TABLE `supplier_offer_items` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_offer_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `supplier_offers`
--

DROP TABLE IF EXISTS `supplier_offers`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `supplier_offers` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `projectId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `supplierId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `totalPrice` double NOT NULL,
  `currency` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'EGP',
  `availabilityScore` double NOT NULL,
  `coverageRatio` double NOT NULL,
  `deliveryEstimateDays` int NOT NULL,
  `rank` int NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `supplier_offers_projectId_idx` (`projectId`),
  KEY `supplier_offers_supplierId_idx` (`supplierId`),
  KEY `supplier_offers_rank_idx` (`rank`),
  CONSTRAINT `supplier_offers_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `projects` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `supplier_offers_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `trader_profiles` (`id`) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `supplier_offers`
--

LOCK TABLES `supplier_offers` WRITE;
/*!40000 ALTER TABLE `supplier_offers` DISABLE KEYS */;
/*!40000 ALTER TABLE `supplier_offers` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `support_tickets`
--

DROP TABLE IF EXISTS `support_tickets`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `support_tickets` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `title` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('OPEN','PENDING','RESOLVED','CLOSED') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'OPEN',
  `attachments` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `support_tickets_userId_idx` (`userId`),
  CONSTRAINT `support_tickets_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `support_tickets`
--

LOCK TABLES `support_tickets` WRITE;
/*!40000 ALTER TABLE `support_tickets` DISABLE KEYS */;
/*!40000 ALTER TABLE `support_tickets` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `system_settings`
--

DROP TABLE IF EXISTS `system_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `system_settings` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `key` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `value` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `category` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'general',
  `label` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_unicode_ci,
  `updatedBy` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `system_settings_key_key` (`key`),
  KEY `system_settings_category_idx` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `system_settings`
--

LOCK TABLES `system_settings` WRITE;
/*!40000 ALTER TABLE `system_settings` DISABLE KEYS */;
INSERT INTO `system_settings` VALUES ('01566ae3-6118-4516-9678-0e620af353d8','support_email','support@elevator-marketplace.com','general','Support Email','Customer support email address',NULL,'2025-11-24 19:47:04.851','2025-11-24 19:47:04.851'),('0de69062-5cd7-4266-a27d-4b3f9bc15847','deposit_percentage','0.30','payment','Deposit Percentage','Required deposit percentage for orders (e.g., 0.30 for 30%)',NULL,'2025-11-24 19:47:04.843','2025-11-24 19:47:04.843'),('0f4c53f0-59a6-4479-a34e-0c44132c713f','free_shipping_threshold','5000','shipping','Free Shipping Threshold (EGP)','Order total required for free shipping',NULL,'2025-11-24 19:47:04.848','2025-11-24 19:47:04.848'),('24023a1c-272c-4c2b-9a1e-822d34046ca9','min_order_amount','100','orders','Minimum Order Amount (EGP)','Minimum total order amount required for checkout',NULL,'2025-11-24 19:47:04.841','2025-11-24 19:47:04.841'),('251bc4c0-965b-4e50-adee-b0f04ed95abd','tax_rate','0.14','pricing','Tax Rate (VAT %)','Value Added Tax rate (e.g., 0.14 for 14% VAT)',NULL,'2025-11-24 19:47:04.845','2025-11-24 19:47:04.845'),('2cf1c144-f391-464e-aadc-d7d13583fd81','platform_name','Elevator Marketplace','general','Platform Name','Name of the marketplace platform',NULL,'2025-11-24 19:47:04.849','2025-11-24 19:47:04.849'),('3933b583-e35d-4c1f-96d6-c46e0487bdd6','shipping_fee_default','50','shipping','Default Shipping Fee (EGP)','Default shipping fee for orders within Cairo',NULL,'2025-11-24 19:47:04.846','2025-11-24 19:47:04.846'),('bd141f7e-5581-4db0-9134-583586877799','commission_rate','0.03','pricing','Commission Rate (%)','Platform commission percentage on supplier prices (e.g., 0.03 for 3%)',NULL,'2025-11-24 19:47:04.824','2025-11-24 19:47:04.824'),('e0675898-cb17-47c1-ab99-f02690d07ea9','max_listings_per_trader','1000','limits','Max Listings Per Trader','Maximum number of listings a trader can create',NULL,'2025-11-24 19:47:04.853','2025-11-24 19:47:04.853'),('e4954b7a-33a2-4705-8a38-974a02f7cb18','commission_max_cap_egp','1000','pricing','Max Commission Cap (EGP)','Maximum commission amount per item unit in EGP (e.g., 1000 means max 1000 EGP per unit)',NULL,'2025-11-24 19:47:04.837','2025-11-24 19:47:04.837'),('e4ba5fd8-0708-4cbd-9725-122aa4f350d2','support_phone','+20 123 456 7890','general','Support Phone','Customer support phone number',NULL,'2025-11-24 19:47:04.852','2025-11-24 19:47:04.852'),('e5f55447-f18e-4c29-b347-65233a664052','supplier_accept_timeout_minutes','30','orders','Supplier Accept Timeout (Minutes)','Time limit for supplier to accept or reject an order assignment before fallback to next supplier',NULL,'2025-11-24 19:47:04.854','2025-11-24 19:47:04.854');
/*!40000 ALTER TABLE `system_settings` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `trader_profiles`
--

DROP TABLE IF EXISTS `trader_profiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `trader_profiles` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `userId` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `companyName` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `companySlug` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `commercialRecord` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `taxId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `logo` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `coverImage` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `address` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `city` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `governorate` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `country` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Egypt',
  `isVerified` tinyint(1) NOT NULL DEFAULT '0',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `rating` double NOT NULL DEFAULT '0',
  `totalSales` int NOT NULL DEFAULT '0',
  `totalOrders` int NOT NULL DEFAULT '0',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  `descriptionAr` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `trader_profiles_userId_key` (`userId`),
  UNIQUE KEY `trader_profiles_companySlug_key` (`companySlug`),
  KEY `trader_profiles_companySlug_idx` (`companySlug`),
  KEY `trader_profiles_isActive_idx` (`isActive`),
  CONSTRAINT `trader_profiles_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `trader_profiles`
--

LOCK TABLES `trader_profiles` WRITE;
/*!40000 ALTER TABLE `trader_profiles` DISABLE KEYS */;
INSERT INTO `trader_profiles` VALUES ('2903f11a-5abd-4688-923e-f4eeeff51e23','b41f6c95-e87f-4bca-aaa9-953ba4f11af8','Elevator Parts Co.','elevator-parts-co','Leading supplier of elevator spare parts',NULL,NULL,NULL,NULL,'+201234567891',NULL,'Cairo','Cairo','Egypt',0,1,0,0,0,'2025-11-24 19:47:04.670','2025-11-24 19:47:04.670',NULL);
/*!40000 ALTER TABLE `trader_profiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `phone` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `role` enum('ADMIN','TRADER','CUSTOMER') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'CUSTOMER',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_key` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES ('a2d8ea84-1e95-463c-8214-ca99d64130f8','customer@elevatorparts.com','$2b$10$uFfn4iIBNeqNJ0yFzJu7teE7qbaoVy3RqkbgKgVt7T5IBahMaRNmG','Test Customer','+201234567892','CUSTOMER',1,'2025-11-24 19:47:04.756','2025-11-24 19:47:04.756'),('b41f6c95-e87f-4bca-aaa9-953ba4f11af8','trader@elevatorparts.com','$2b$10$lbrx0GdlsiYdEhyjX2xK1OTz5tSELo9qBPgu/lN/llcevqmERklci','Test Trader','+201234567891','TRADER',1,'2025-11-24 19:47:04.670','2025-11-24 19:47:04.670'),('c7bd1a70-5087-4aca-8594-9987032ba856','admin@elevatorparts.com','$2b$10$OxCkiLbIaxu.rAgV4B9LOueY6yrhdIMoDi4zGwrayDBmNu8UJrk5q','System Administrator','+201234567890','ADMIN',1,'2025-11-24 19:47:04.544','2025-11-24 19:47:04.544');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `webhook_events`
--

DROP TABLE IF EXISTS `webhook_events`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `webhook_events` (
  `id` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `provider` varchar(191) COLLATE utf8mb4_unicode_ci NOT NULL,
  `eventType` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `orderId` varchar(191) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payload` json NOT NULL,
  `headers` json DEFAULT NULL,
  `receivedAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `webhook_events_provider_idx` (`provider`),
  KEY `webhook_events_orderId_idx` (`orderId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `webhook_events`
--

LOCK TABLES `webhook_events` WRITE;
/*!40000 ALTER TABLE `webhook_events` DISABLE KEYS */;
/*!40000 ALTER TABLE `webhook_events` ENABLE KEYS */;
UNLOCK TABLES;
SET @@SESSION.SQL_LOG_BIN = @MYSQLDUMP_TEMP_LOG_BIN;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2025-11-24 22:21:15
