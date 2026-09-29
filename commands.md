docker-compose -f docker-compose.dev.yml exec -T mysql mysql -u "$MYSQL_USER" -p"${MYSQL_PASSWORD:?set MYSQL_PASSWORD}" elevator_dev -e "DESCRIBE delivery_notes;" 2>&1 | grep -v "Warning"

 cd "/Users/mahmoodmakhloof/Projects/elevator-ecommerce" && docker-compose -f docker-compose.dev.yml logs --tail=50 backend