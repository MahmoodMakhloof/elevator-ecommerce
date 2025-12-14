<?php
/*
Plugin Name: Montra Elevator Pricing
Description: بلجن لحساب سعر المصعد بناءً على المواصفات.
Version: 1.0
Author: Mahmood Makhloof
*/

// أضف الإجراءات اللازمه لعرض الفورم على الصفحة

function montra_elevator_form() {
    ob_start(); ?>

    <form method="POST" action="">
        <label for="floors">عدد الأدوار:</label>
        <select name="floors" id="floors">
            <option value="1">1 دور</option>
            <option value="2">2 دور</option>
            <option value="3">3 دور</option>
        </select>

        <label for="elevator_type">نوع المصعد:</label>
        <select name="elevator_type" id="elevator_type">
            <option value="electric">كهربائي</option>
            <option value="hydraulic">هيدروليك</option>
        </select>

        <label for="machine_type">نوع الماكينة:</label>
        <select name="machine_type" id="machine_type">
            <option value="gear">Gear</option>
            <option value="gearless">Gearless</option>
        </select>

        <label for="doors">نوع الأبواب:</label>
        <select name="doors" id="doors">
            <option value="manual">يدوي</option>
            <option value="automatic">أوتوماتيك</option>
        </select>

        <label for="location">الموقع:</label>
        <select name="location" id="location">
            <option value="riyadh">الرياض</option>
            <option value="jeddah">جدة</option>
        </select>

        <button type="submit" name="calculate_price">حساب السعر</button>
    </form>

    <?php
    if (isset($_POST['calculate_price'])) {
        $floors = $_POST['floors'];
        $elevator_type = $_POST['elevator_type'];
        $machine_type = $_POST['machine_type'];
        $doors = $_POST['doors'];
        $location = $_POST['location'];

        $price = calculate_price($floors, $elevator_type, $machine_type, $doors, $location);
        echo "<p>السعر النهائي: " . number_format($price) . " ريال</p>";
    }

    return ob_get_clean();
}

add_shortcode('elevator_pricing_form', 'montra_elevator_form');

// دالة لحساب السعر بناءً على المدخلات
function calculate_price($floors, $elevator_type, $machine_type, $doors, $location) {
    $base_price = 10000; // سعر أساسي

    // إضافة تكلفة الأدوار
    $base_price += $floors * 2000;

    // إضافة تكلفة نوع المصعد
    if ($elevator_type == 'electric') {
        $base_price += 25000;
    } else {
        $base_price += 30000;
    }

    // إضافة تكلفة نوع الماكينة
    if ($machine_type == 'gear') {
        $base_price += 5000;
    } else {
        $base_price += 8000;
    }

    // إضافة تكلفة الأبواب
    if ($doors == 'manual') {
        $base_price += 1500;
    } else {
        $base_price += 3000;
    }

    // إضافة تكلفة الموقع
    if ($location == 'riyadh') {
        $base_price += 1000;
    } else {
        $base_price += 1500;
    }

    return $base_price;
}