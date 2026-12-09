
/* ==========================================
   1. GLOBAL VARIABLES
========================================== */

// 保存するデータ
let spots = JSON.parse(localStorage.getItem("qrMapSpots")) || [];

// 地図の初期位置（大阪）
let map = L.map("map").setView([34.6937, 135.5023], 12);

// Markerを保存する配列
let markers = [];

// Route
let routeLine = null;

// 現在地
let currentPosition = null;
let currentMarker = null;

// QR Scanner
let html5QrCode = null;
let isScanning = false;

// 並び替え
let sortMode = "normal";


/* ==========================================
   2. LEAFLET MAP
========================================== */

// 国土地理院の地図
L.tileLayer(
    "https://cyberjapandata.gsi.go.jp/xyz/std/{z}/{x}/{y}.png",
    {
        maxZoom: 18,
        attribution: "地図データ：国土地理院"
    }
).addTo(map);


/* ==========================================
   3. LOCAL STORAGE
========================================== */

// データを保存する関数
function saveSpots() {

    localStorage.setItem(
        "qrMapSpots",
        JSON.stringify(spots)
    );

}


/* ==========================================
   4. QR CODE DATA CONVERSION
========================================== */

// QRコードの文字をデータに変換する
function parseQRData(text) {

    const data = text.trim().split(",");

    if (data.length !== 3) {
        throw new Error(
            "QRコードの形式が正しくありません。"
        );
    }

    const name = data[0].trim();
    const lat = Number(data[1].trim());
    const lng = Number(data[2].trim());

    if (
        !name ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
    ) {
        throw new Error(
            "場所の名前・緯度・経度を確認してください。"
        );
    }

    return {
        name: name,
        lat: lat,
        lng: lng
    };

}


/* ==========================================
   5. ADD SPOT
========================================== */

// スポットを追加する共通関数
function addSpot(data) {

    // 同じ場所があるか確認
    const exists = spots.some(spot =>
        spot.name === data.name &&
        Math.abs(spot.lat - data.lat) < 0.0000001 &&
        Math.abs(spot.lng - data.lng) < 0.0000001
    );

    if (exists) {
        showMessage("このスポットは登録済みです。");
        return false;
    }

    const newSpot = {
        id: Date.now().toString() +
            Math.random().toString(36).slice(2, 7),

        name: data.name,
        lat: data.lat,
        lng: data.lng,

        createdAt: new Date().toLocaleString("ja-JP"),

        memo: ""
    };

    spots.push(newSpot);

    saveSpots();

    renderAll();

    map.setView(
        [newSpot.lat, newSpot.lng],
        15
    );

    showMessage(
        "「" + newSpot.name + "」を登録しました！"
    );

    return true;

}


/* ==========================================
   6. QR CODE RESULT
========================================== */

// QRの読み取り結果を処理する
function handleQRResult(decodedText) {

    try {

        const data = parseQRData(decodedText);

        addSpot(data);

    } catch (error) {

        showMessage("エラー：" + error.message);

    }

}


/* ==========================================
   7. MESSAGE
========================================== */

function showMessage(message) {

    document.getElementById("message").textContent =
        message;

}


/* ==========================================
   8. MAP MARKERS
========================================== */

// MapのMarkerを更新
function renderMarkers() {

    // 古いMarkerを削除
    markers.forEach(marker => map.removeLayer(marker));

    markers = [];

    // 新しいMarkerを作る
    spots.forEach((spot, index) => {

        const numberIcon = L.divIcon({

            className: "",

            html:
                '<div class="number-pin">' +
                (index + 1) +
                '</div>',

            iconSize: [32, 32],

            iconAnchor: [16, 16]

        });

        const marker = L.marker(
            [spot.lat, spot.lng],
            { icon: numberIcon }
        ).addTo(map);

        marker.bindPopup(
            "<b>" + escapeHTML(spot.name) + "</b><br>" +
            "登録日時：" + escapeHTML(spot.createdAt)
        );

        markers.push(marker);

    });

    // Routeも更新
    if (routeLine) {
        map.removeLayer(routeLine);
        routeLine = null;
    }

}


/* ==========================================
   9. HTML ESCAPE
========================================== */

// HTMLへの不正な文字の挿入を防ぐ
function escapeHTML(value) {

    return String(value).replace(
        /[&<>"']/g,
        character => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[character]
    );

}


/* ==========================================
   10. DISTANCE CALCULATION
========================================== */

// 2つの場所の距離を計算する（Haversine）
function calculateDistance(lat1, lng1, lat2, lng2) {

    const R = 6371000;

    const toRad = degree => degree * Math.PI / 180;

    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) ** 2;

    const c = 2 * Math.atan2(
        Math.sqrt(a),
        Math.sqrt(1 - a)
    );

    return R * c;

}


// 距離を表示する
function formatDistance(distance) {

    if (distance >= 1000) {

        return (distance / 1000).toFixed(1) + " km";

    }

    return Math.round(distance) + " m";

}


/* ==========================================
   11. SPOT LIST
========================================== */

// Spot Listを表示
function renderSpotList() {

    const list = document.getElementById("spot-list");

    list.replaceChildren();

    let displaySpots = [...spots];

    // 近い順
    if (sortMode === "near" && currentPosition) {

        displaySpots.sort((a, b) => {

            const distanceA = calculateDistance(
                currentPosition.lat,
                currentPosition.lng,
                a.lat,
                a.lng
            );

            const distanceB = calculateDistance(
                currentPosition.lat,
                currentPosition.lng,
                b.lat,
                b.lng
            );

            return distanceA - distanceB;

        });

    }

    if (displaySpots.length === 0) {

        const empty = document.createElement("p");

        empty.className = "empty-message";

        empty.textContent =
            "まだスポットが登録されていません。";

        list.appendChild(empty);

    }

    displaySpots.forEach(spot => {

        const card = document.createElement("div");

        card.className = "spot-card";

        const info = document.createElement("div");

        info.className = "spot-info";

        const title = document.createElement("h3");

        title.textContent = "📍 " + spot.name;

        const coordinates = document.createElement("p");

        coordinates.textContent =
            "緯度：" + spot.lat +
            " / 経度：" + spot.lng;

        const created = document.createElement("p");

        created.textContent =
            "登録日時：" + spot.createdAt;

        info.appendChild(title);
        info.appendChild(coordinates);
        info.appendChild(created);

        // 現在地からの距離
        if (currentPosition) {

            const distance = calculateDistance(
                currentPosition.lat,
                currentPosition.lng,
                spot.lat,
                spot.lng
            );

            const distanceText = document.createElement("p");

            distanceText.textContent =
                "📏 現在地から：" +
                formatDistance(distance);

            info.appendChild(distanceText);

        }

        // Memo
        const memoInput = document.createElement("input");

        memoInput.type = "text";
        memoInput.className = "memo-input";
        memoInput.placeholder = "感想・メモを入力";
        memoInput.value = spot.memo || "";

        memoInput.addEventListener("change", () => {

            const target = spots.find(item => item.id === spot.id);

            if (target) {
                target.memo = memoInput.value;
                saveSpots();
                showMessage("メモを保存しました。");
            }

        });

        info.appendChild(memoInput);

        // Buttons
        const actions = document.createElement("div");

        actions.className = "spot-actions";

        const viewButton = document.createElement("button");

        viewButton.className = "view-btn";
        viewButton.textContent = "地図で見る";

        viewButton.addEventListener("click", () => {

            map.setView(
                [spot.lat, spot.lng],
                16
            );

            const markerIndex = spots.findIndex(
                item => item.id === spot.id
            );

            if (markers[markerIndex]) {
                markers[markerIndex].openPopup();
            }

        });

        const deleteButton = document.createElement("button");

        deleteButton.className = "delete-btn";
        deleteButton.textContent = "削除";

        deleteButton.addEventListener("click", () => {

            if (confirm(
                "「" + spot.name + "」を削除しますか？"
            )) {

                deleteSpot(spot.id);

            }

        });

        actions.appendChild(viewButton);
        actions.appendChild(deleteButton);

        card.appendChild(info);
        card.appendChild(actions);

        list.appendChild(card);

    });

    // Spot count
    document.getElementById("spot-count").textContent =
        spots.length + " spots";

}


/* ==========================================
   12. DELETE SPOT
========================================== */

function deleteSpot(id) {

    spots = spots.filter(spot => spot.id !== id);

    saveSpots();

    renderAll();

    showMessage("スポットを削除しました。");

}


/* ==========================================
   13. RENDER ALL
========================================== */

function renderAll() {

    renderMarkers();

    renderSpotList();

}


/* ==========================================
   14. CURRENT LOCATION / GPS
========================================== */

function getCurrentLocation() {

    const gpsMessage = document.getElementById("gps-message");

    if (!navigator.geolocation) {

        gpsMessage.textContent =
            "このブラウザは位置情報に対応していません。";

        return;

    }

    gpsMessage.textContent =
        "現在地を取得しています...";

    navigator.geolocation.getCurrentPosition(

        function(position) {

            const lat = position.coords.latitude;
            const lng = position.coords.longitude;

            currentPosition = {
                lat: lat,
                lng: lng
            };

            // 古い現在地Markerを削除
            if (currentMarker) {
                map.removeLayer(currentMarker);
            }

            // 現在地にCircle Marker
            currentMarker = L.circleMarker(
                [lat, lng],
                {
                    radius: 10,
                    color: "#ffffff",
                    weight: 3,
                    fillColor: "#2563eb",
                    fillOpacity: 1
                }
            ).addTo(map);

            currentMarker.bindPopup("📍 現在地").openPopup();

            // 地図を現在地に移動
            map.setView([lat, lng], 15);

            gpsMessage.textContent =
                "現在地を取得しました。";

            // 距離を再表示
            renderSpotList();

        },

        function(error) {

            const errors = {
                1: "位置情報の許可が必要です。",
                2: "現在地を取得できませんでした。",
                3: "位置情報の取得がタイムアウトしました。"
            };

            gpsMessage.textContent =
                errors[error.code] ||
                "位置情報の取得に失敗しました。";

        },

        {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 0
        }

    );

}


/* ==========================================
   15. SHOW ALL MARKERS
========================================== */

function showAllMarkers() {

    if (spots.length === 0) {

        showMessage("スポットがありません。");

        return;

    }

    const bounds = L.latLngBounds(
        spots.map(spot => [spot.lat, spot.lng])
    );

    // 現在地も含める
    if (currentPosition) {

        bounds.extend([
            currentPosition.lat,
            currentPosition.lng
        ]);

    }

    map.fitBounds(bounds, {
        padding: [40, 40],
        maxZoom: 15
    });

}


/* ==========================================
   16. ROUTE DISPLAY
========================================== */

function showRoute() {

    if (spots.length < 2) {

        showMessage(
            "ルート表示には2つ以上のスポットが必要です。"
        );

        return;

    }

    if (routeLine) {

        map.removeLayer(routeLine);

    }

    const routePoints = spots.map(spot => [
        spot.lat,
        spot.lng
    ]);

    routeLine = L.polyline(
        routePoints,
        {
            color: "#2563eb",
            weight: 4,
            opacity: 0.8,
            dashArray: "8, 8"
        }
    ).addTo(map);

    map.fitBounds(routeLine.getBounds(), {
        padding: [40, 40]
    });

    showMessage(
        "登録した順番でルートを表示しました。"
    );

}


/* ==========================================
   17. CAMERA QR SCANNER
========================================== */

// カメラを開始
async function startCamera() {

    if (!window.isSecureContext) {

        showMessage(
            "カメラを使うにはHTTPSまたはlocalhostが必要です。"
        );

        return;

    }

    if (!window.Html5Qrcode) {

        showMessage("QRライブラリを読み込めませんでした。");

        return;

    }

    try {

        if (html5QrCode) {
            await stopCamera();
        }

        html5QrCode = new Html5Qrcode("reader");

        await html5QrCode.start(

            { facingMode: "environment" },

            {
                fps: 10,
                qrbox: {
                    width: 220,
                    height: 220
                }
            },

            async function(decodedText) {

                const scanner = html5QrCode;

                await stopCamera();

                handleQRResult(decodedText);

            },

            function() {
                // QRがまだ見つからない場合
            }

        );

        isScanning = true;

        showMessage("カメラを起動しました。QRコードを映してください。");

    } catch (error) {

        isScanning = false;

        html5QrCode = null;

        showMessage(
            "カメラを起動できませんでした。権限・HTTPS・カメラを確認してください。"
        );

    }

}


// カメラを停止
async function stopCamera() {

    if (html5QrCode && isScanning) {

        try {

            await html5QrCode.stop();

        } catch (error) {

            console.error(error);

        }

    }

    if (html5QrCode) {

        try {

            await html5QrCode.clear();

        } catch (error) {

            console.error(error);

        }

    }

    html5QrCode = null;

    isScanning = false;

}


/* ==========================================
   18. QR IMAGE FILE SCAN
========================================== */

async function scanQRImage(file) {

    if (!file) return;

    if (!file.type.startsWith("image/")) {

        showMessage("画像ファイルを選択してください。");

        return;

    }

    try {

        await stopCamera();

        html5QrCode = new Html5Qrcode("reader");

        const decodedText = await html5QrCode.scanFile(
            file,
            true
        );

        handleQRResult(decodedText);

    } catch (error) {

        showMessage(
            "QRコードを読み取れませんでした。画像を確認してください。"
        );

    } finally {

        if (html5QrCode) {

            try {
                await html5QrCode.clear();
            } catch (error) {
                console.error(error);
            }

        }

        html5QrCode = null;

        isScanning = false;

        document.getElementById("qr-file").value = "";

    }

}


/* ==========================================
   19. MANUAL SPOT REGISTRATION
========================================== */

function addManualSpot() {

    const name = document.getElementById("manual-name").value.trim();

    const lat = Number(
        document.getElementById("manual-lat").value
    );

    const lng = Number(
        document.getElementById("manual-lng").value
    );

    if (
        !name ||
        document.getElementById("manual-lat").value.trim() === "" ||
        document.getElementById("manual-lng").value.trim() === "" ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 || lat > 90 ||
        lng < -180 || lng > 180
    ) {

        showMessage("正しい場所の名前・緯度・経度を入力してください。");

        return;

    }

    const added = addSpot({
        name: name,
        lat: lat,
        lng: lng
    });

    if (added) {

        document.getElementById("manual-name").value = "";
        document.getElementById("manual-lat").value = "";
        document.getElementById("manual-lng").value = "";

    }

}


/* ==========================================
   20. DELETE ALL SPOTS
========================================== */

function deleteAllSpots() {

    if (spots.length === 0) {

        showMessage("削除するスポットがありません。");

        return;

    }

    if (confirm("すべてのスポットを削除しますか？")) {

        spots = [];

        saveSpots();

        renderAll();

        if (routeLine) {
            map.removeLayer(routeLine);
            routeLine = null;
        }

        showMessage("すべてのスポットを削除しました。");

    }

}


/* ==========================================
   21. BUTTON EVENTS
========================================== */

// Camera Start
document.getElementById("start-camera")
    .addEventListener("click", startCamera);

// Camera Stop
document.getElementById("stop-camera")
    .addEventListener("click", async () => {

        await stopCamera();

        showMessage("カメラを停止しました。");

    });

// QR Image Upload
document.getElementById("qr-file")
    .addEventListener("change", event => {

        const file = event.target.files[0];

        scanQRImage(file);

    });

// GPS
document.getElementById("current-location")
    .addEventListener("click", getCurrentLocation);

// Show All
document.getElementById("show-all")
    .addEventListener("click", showAllMarkers);

// Route
document.getElementById("show-route")
    .addEventListener("click", showRoute);

// Sort Near
document.getElementById("sort-near")
    .addEventListener("click", () => {

        if (!currentPosition) {

            showMessage("先に現在地を取得してください。");

            return;

        }

        sortMode = "near";

        renderSpotList();

    });

// Sort Normal
document.getElementById("sort-normal")
    .addEventListener("click", () => {

        sortMode = "normal";

        renderSpotList();

    });

// Delete All
document.getElementById("delete-all")
    .addEventListener("click", deleteAllSpots);

// Manual Add
document.getElementById("manual-add")
    .addEventListener("click", addManualSpot);


/* ==========================================
   22. INITIALIZE APP
========================================== */

// 保存されているデータを表示
renderAll();

console.log("QR Code Map App Started!");
