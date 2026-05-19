/* --- 1. KONFIGURASI AWAL & STATE --- */
const infoRakaat = {
    "Subuh": 2,
    "Dzuhur": 4,
    "Ashar": 4,
    "Maghrib": 3,
    "Isya": 4
};

let daftarQadha = JSON.parse(localStorage.getItem('dataQadha')) || [];
let attendanceHistory = JSON.parse(localStorage.getItem('attendanceHistory')) || {};

let userLat = -6.2615;
let userLng = 106.8106;
let isUsingGPS = false;

const sholatSelect = document.getElementById('sholatSelect');
const jumlahInput = document.getElementById('jumlahInput');
const addBtn = document.getElementById('addBtn');
const totalRakaatEl = document.getElementById('totalRakaat');
const qadhaListEl = document.getElementById('qadhaList');
const clearAllBtn = document.getElementById('clearAllBtn');

const confirmModal = document.getElementById('confirmModal');
const cancelModalBtn = document.getElementById('cancelModalBtn');
const confirmClearBtn = document.getElementById('confirmClearBtn');
const locationText = document.getElementById('locationText');

const trackerWidget = document.getElementById('trackerWidget');
const trackerTitle = document.getElementById('trackerTitle');
const trackerDeadline = document.getElementById('trackerDeadline');
const btnSudahSholat = document.getElementById('btnSudahSholat');

let currentTrackerAction = null;

/* --- 2. LOGIKA UI QADHA UTAMA --- */
function renderUI() {
    qadhaListEl.innerHTML = '';
    let totalSemuaRakaat = 0;

    if (daftarQadha.length === 0) {
        qadhaListEl.innerHTML = `
            <div class="flex flex-col items-center justify-center text-center p-6 bg-slate-50 rounded-xl border border-dashed border-slate-300 h-32">
                <span class="text-2xl mb-2">✨</span>
                <p class="text-sm text-slate-500 font-medium">Alhamdulillah, tidak ada catatan qadha.</p>
            </div>`;
        clearAllBtn.classList.add('hidden');
    } else {
        clearAllBtn.classList.remove('hidden');

        daftarQadha.forEach((item) => {
            totalSemuaRakaat += item.totalRakaatItem;
            const li = document.createElement('li');

            const isAuto = item.isAuto ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white';

            li.className = `flex justify-between items-center p-3.5 rounded-xl border shadow-sm transition-colors group ${isAuto}`;

            li.innerHTML = `
                <div class="flex flex-col">
                    <div class="flex items-center gap-2">
                        <span class="font-bold text-slate-800">${item.namaSholat}</span>
                        <span class="bg-emerald-100 text-emerald-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                            ${item.jumlahKali}x
                        </span>
                        ${item.isAuto ? \`<span class="bg-indigo-100 text-indigo-700 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">Auto-Miss</span>\` : ''}
                    </div>
                    <div class="flex items-center gap-2 mt-0.5">
                        <span class="text-xs font-medium text-emerald-600">${item.totalRakaatItem} Rakaat</span>
                        <span class="text-[10px] text-slate-400">&bull; ${item.tanggal}</span>
                    </div>
                </div>
                <button onclick="hapusItem(${item.id})" class="text-slate-300 hover:text-red-500 hover:bg-red-50 p-2 rounded-lg transition-all focus:outline-none opacity-100 sm:opacity-0 sm:group-hover:opacity-100" title="Hapus">
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                </button>
            `;
            qadhaListEl.appendChild(li);
        });
    }

    animateValue(totalRakaatEl, parseInt(totalRakaatEl.innerText) || 0, totalSemuaRakaat, 300);
    localStorage.setItem('dataQadha', JSON.stringify(daftarQadha));
}

addBtn.addEventListener('click', () => {
    const namaSholat = sholatSelect.value;
    let jumlahKali = parseInt(jumlahInput.value);
    if (isNaN(jumlahKali) || jumlahKali < 1) jumlahKali = 1;

    const dateObj = new Date();
    const dateStr = dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) + ', ' +
        dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    daftarQadha.push({
        id: Date.now(),
        namaSholat: namaSholat,
        jumlahKali: jumlahKali,
        totalRakaatItem: infoRakaat[namaSholat] * jumlahKali,
        tanggal: dateStr,
        isAuto: false
    });

    jumlahInput.value = 1;
    renderUI();
    scrollToBottom();
});

window.hapusItem = (id) => {
    daftarQadha = daftarQadha.filter(item => item.id !== id);
    renderUI();
};

clearAllBtn.addEventListener('click', () => confirmModal.classList.remove('hidden'));
cancelModalBtn.addEventListener('click', () => confirmModal.classList.add('hidden'));
confirmClearBtn.addEventListener('click', () => {
    daftarQadha = [];
    confirmModal.classList.add('hidden');
    renderUI();
});

function scrollToBottom() {
    setTimeout(() => {
        const scrollContainer = document.querySelector('.overflow-y-auto');
        if(scrollContainer) {
            scrollContainer.scrollTop = scrollContainer.scrollHeight;
        }
    }, 50);
}

function animateValue(obj, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start);
        if (progress < 1) window.requestAnimationFrame(step);
        else obj.innerHTML = end;
    };
    window.requestAnimationFrame(step);
}

/* --- 3. LOGIKA TRACKER ABSENSI OTOMATIS (UPDATED) --- */

function initLocation() {
    let locationResolved = false;

    // Fallback manual timeout (5 detik) jika browser nge-hang/user diamkan prompt
    const fallbackTimer = setTimeout(() => {
        if (!locationResolved) {
            locationResolved = true;
            console.log("GPS timeout manual. Memakai default.");
            locationText.innerText = "Jakarta Selatan (Default)";
            fetchPrayerTimes();
        }
    }, 5000);

    if ("geolocation" in navigator) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                if (locationResolved) return;
                locationResolved = true;
                clearTimeout(fallbackTimer);
                userLat = position.coords.latitude;
                userLng = position.coords.longitude;
                isUsingGPS = true;
                locationText.innerText = "GPS Aktif (Akurat)";
                fetchPrayerTimes();
            },
            (error) => {
                if (locationResolved) return;
                locationResolved = true;
                clearTimeout(fallbackTimer);
                console.log("GPS ditolak/gagal. Memakai default.");
                locationText.innerText = "Jakarta Selatan (Default)";
                fetchPrayerTimes();
            },
            { timeout: 5000, maximumAge: 60000 }
        );
    } else {
        if (locationResolved) return;
        locationResolved = true;
        clearTimeout(fallbackTimer);
        locationText.innerText = "Jakarta Selatan (Default)";
        fetchPrayerTimes();
    }
}

function fetchPrayerTimes() {
    const today = new Date();
    const unixTime = Math.floor(today.getTime() / 1000);

    const url = \`https://api.aladhan.com/v1/timings/\${unixTime}?latitude=\${userLat}&longitude=\${userLng}&method=20\`;

    fetch(url)
        .then(res => res.json())
        .then(data => {
            const timings = data.data.timings;
            processAttendance(timings);
        })
        .catch(err => {
            console.error("Gagal mengambil jadwal:", err);
            locationText.innerText = "Gagal mengambil jadwal";
        });
}

function processAttendance(timings) {
    const now = new Date();

    // Helper untuk membuat Object Date dari jam String (misal "15:20")
    // offsetDays digunakan untuk men-set hari kemarin (-1) atau besok (+1)
    const parseToDate = (timeStr, offsetDays = 0) => {
        const [h, m] = timeStr.split(':');
        const d = new Date();
        d.setDate(d.getDate() + offsetDays);
        d.setHours(parseInt(h), parseInt(m), 0, 0);
        return d;
    };

    // Format tanggal HARI INI dan KEMARIN untuk Key Penyimpanan History
    const todayStr = \`\${now.getDate()}-\${now.getMonth() + 1}-\${now.getFullYear()}\`;

    const yesterday = new Date(now.getTime() - (24 * 60 * 60 * 1000));
    const yesterdayStr = \`\${yesterday.getDate()}-\${yesterday.getMonth() + 1}-\${yesterday.getFullYear()}\`;

    // Menyusun timeline 24 Jam ke belakang hingga besok pagi
    const scheduleToCheck = [
        {
            id: 'Isya',
            histKey: \`\${yesterdayStr}_Isya\`,
            start: parseToDate(timings.Isha, -1), // Isya Kemarin
            end: parseToDate(timings.Fajr, 0),    // Subuh Hari Ini
            nextName: 'Subuh'
        },
        {
            id: 'Subuh',
            histKey: \`\${todayStr}_Subuh\`,
            start: parseToDate(timings.Fajr, 0),
            end: parseToDate(timings.Sunrise, 0),
            nextName: 'Syuruq'
        },
        {
            id: 'Dzuhur',
            histKey: \`\${todayStr}_Dzuhur\`,
            start: parseToDate(timings.Dhuhr, 0),
            end: parseToDate(timings.Asr, 0),
            nextName: 'Ashar'
        },
        {
            id: 'Ashar',
            histKey: \`\${todayStr}_Ashar\`,
            start: parseToDate(timings.Asr, 0),
            end: parseToDate(timings.Maghrib, 0),
            nextName: 'Maghrib'
        },
        {
            id: 'Maghrib',
            histKey: \`\${todayStr}_Maghrib\`,
            start: parseToDate(timings.Maghrib, 0),
            end: parseToDate(timings.Isha, 0),
            nextName: 'Isya'
        },
        {
            id: 'Isya',
            histKey: \`\${todayStr}_Isya\`,
            start: parseToDate(timings.Isha, 0), // Isya Hari Ini
            end: parseToDate(timings.Fajr, 1),   // Subuh Besok
            nextName: 'Subuh'
        }
    ];

    let isAnyWidgetActive = false;
    let needUIRefresh = false;

    scheduleToCheck.forEach(prayer => {
        const status = attendanceHistory[prayer.histKey];

        // Jika waktu sekarang sudah melewati waktu adzan sholat ini
        if (now >= prayer.start) {

            // Dan jika waktu sekarang MASIH SEBELUM batas waktu (deadline)
            if (now < prayer.end) {
                if (!status) {
                    showTrackerUI(prayer, prayer.histKey);
                    isAnyWidgetActive = true;
                }
            }
            // Jika waktu sekarang SUDAH MELEWATI batas waktu
            else {
                if (!status) {
                    autoAddMissedPrayer(prayer.id, prayer.histKey);
                    needUIRefresh = true;
                }
            }
        }
    });

    if (!isAnyWidgetActive) {
        trackerWidget.classList.add('hidden');
    }

    if (needUIRefresh) {
        renderUI();
        scrollToBottom();
    }

    // Cek ulang setiap 30 detik
    setTimeout(fetchPrayerTimes, 30000);
}

function showTrackerUI(prayerObj, historyKey) {
    trackerTitle.innerText = \`Waktu \${prayerObj.id} telah tiba\`;

    const timeStr = prayerObj.end.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    trackerDeadline.innerText = \`Batas waktu: \${prayerObj.nextName} (\${timeStr})\`;

    trackerWidget.classList.remove('hidden');

    btnSudahSholat.removeEventListener('click', currentTrackerAction);

    currentTrackerAction = () => {
        attendanceHistory[historyKey] = 'done';
        localStorage.setItem('attendanceHistory', JSON.stringify(attendanceHistory));

        trackerWidget.classList.add('hidden');

        locationText.innerText = \`Alhamdulillah, \${prayerObj.id} tercatat\`;
        setTimeout(() => {
            locationText.innerText = isUsingGPS ? "GPS Aktif (Akurat)" : "Jakarta Selatan (Default)";
        }, 3000);
    };

    btnSudahSholat.addEventListener('click', currentTrackerAction);
}

function autoAddMissedPrayer(prayerName, historyKey) {
    attendanceHistory[historyKey] = 'missed';
    localStorage.setItem('attendanceHistory', JSON.stringify(attendanceHistory));

    const dateObj = new Date();
    const dateStr = dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });

    daftarQadha.push({
        id: Date.now() + Math.random(),
        namaSholat: prayerName,
        jumlahKali: 1,
        totalRakaatItem: infoRakaat[prayerName],
        tanggal: \`\${dateStr} (Terlewat)\`,
        isAuto: true
    });
}

/* --- 4. REGISTRASI SERVICE WORKER --- */
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then(registration => {
                console.log('ServiceWorker registration successful with scope: ', registration.scope);
            })
            .catch(err => {
                console.log('ServiceWorker registration failed: ', err);
            });
    });
}

// Mulai aplikasi
renderUI();
initLocation();
