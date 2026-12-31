package com.example

import android.content.Context
import android.net.wifi.WifiManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.BufferedWriter
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.nio.charset.StandardCharsets
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Jembatan Multiplayer Wi-Fi (LAN) Native untuk Abrizam Racing.
 * - Penemuan Room Otomatis via UDP Broadcast (tanpa perlu ketik kode panjang!).
 * - Mendukung kode room ringkas 4 angka sebagai cadangan pencarian instan.
 * - Koneksi balapan langsung via TCP Socket (latensi rendah, tanpa server internet).
 */
class LanMultiplayerBridge(
  context: Context,
  private val webView: WebView
) {
  private val appContext = context.applicationContext
  private val executor = Executors.newCachedThreadPool()
  private var multicastLock: WifiManager.MulticastLock? = null

  private val running = AtomicBoolean(true)
  private val hosting = AtomicBoolean(false)
  private val scanning = AtomicBoolean(false)
  private val connected = AtomicBoolean(false)

  @Volatile private var tcpServer: ServerSocket? = null
  @Volatile private var tcpSocket: Socket? = null
  @Volatile private var tcpWriter: BufferedWriter? = null
  @Volatile private var udpListenSocket: DatagramSocket? = null
  @Volatile private var hostBeaconData: JSONObject? = null
  @Volatile private var pendingFindCode: String? = null
  @Volatile private var isHostRole: Boolean = false
  @Volatile private var currentCode: String = ""
  @Volatile private var localDeviceId: String = java.util.UUID.randomUUID().toString().take(8)

  private data class DiscoveredRoom(
    val code: String,
    val name: String,
    val mapId: String,
    val laps: Int,
    val carId: String,
    val color: String,
    val hostIp: String,
    val port: Int,
    val deviceId: String,
    var lastSeenMs: Long
  )

  private val discoveredRooms = ConcurrentHashMap<String, DiscoveredRoom>()

  private fun acquireMulticastLock() {
    try {
      if (multicastLock == null) {
        val wm = appContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        multicastLock = wm?.createMulticastLock("AbrizamLanLock")?.apply {
          setReferenceCounted(false)
        }
      }
      if (multicastLock?.isHeld == false) {
        multicastLock?.acquire()
      }
    } catch (_: Exception) {
    }
  }

  private fun releaseMulticastLock() {
    try {
      if (multicastLock?.isHeld == true) {
        multicastLock?.release()
      }
    } catch (_: Exception) {
    }
  }

  private fun collectBroadcastTargets(): List<InetAddress> {
    val targets = linkedSetOf<InetAddress>()
    try {
      targets.add(InetAddress.getByName("255.255.255.255"))
    } catch (_: Exception) {
    }
    try {
      val interfaces = NetworkInterface.getNetworkInterfaces()
      while (interfaces != null && interfaces.hasMoreElements()) {
        val nif = interfaces.nextElement()
        if (!nif.isUp || nif.isLoopback) continue
        for (addr in nif.interfaceAddresses) {
          val bcast = addr.broadcast
          if (bcast is Inet4Address) {
            targets.add(bcast)
          }
        }
      }
    } catch (_: Exception) {
    }
    return targets.toList()
  }

  private fun sendUdpJson(payload: JSONObject, targetIp: InetAddress? = null) {
    val bytes = payload.toString().toByteArray(StandardCharsets.UTF_8)
    var sock: DatagramSocket? = null
    try {
      sock = DatagramSocket().apply {
        broadcast = true
        soTimeout = 1000
      }
      val targets = if (targetIp != null) listOf(targetIp) else collectBroadcastTargets()
      for (addr in targets) {
        try {
          sock.send(DatagramPacket(bytes, bytes.size, addr, UDP_PORT))
        } catch (_: Exception) {
        }
      }
    } catch (_: Exception) {
    } finally {
      try { sock?.close() } catch (_: Exception) {}
    }
  }

  private fun dispatchJs(eventName: String, jsonArg: String) {
    val safeJson = JSONObject.quote(jsonArg)
    webView.post {
      try {
        webView.evaluateJavascript(
          "if(window.AbrizamMultiplayer && window.AbrizamMultiplayer.onNativeEvent){window.AbrizamMultiplayer.onNativeEvent(${JSONObject.quote(eventName)}, JSON.parse($safeJson));}",
          null
        )
      } catch (_: Exception) {
      }
    }
  }

  private fun pushRoomsList() {
    val now = System.currentTimeMillis()
    val arr = JSONArray()
    val iterator = discoveredRooms.entries.iterator()
    while (iterator.hasNext()) {
      val entry = iterator.next()
      val r = entry.value
      if (now - r.lastSeenMs > ROOM_TTL_MS) {
        iterator.remove()
        continue
      }
      arr.put(
        JSONObject().apply {
          put("code", r.code)
          put("name", r.name)
          put("mapId", r.mapId)
          put("laps", r.laps)
          put("carId", r.carId)
          put("color", r.color)
          put("hostIp", r.hostIp)
          put("port", r.port)
        }
      )
    }
    dispatchJs("rooms", arr.toString())
  }

  @JavascriptInterface
  fun startScan() {
    if (!running.get()) return
    acquireMulticastLock()
    if (scanning.compareAndSet(false, true)) {
      executor.execute { runUdpListener() }
      executor.execute { runRoomExpiryLoop() }
    }
    // Kirim probe aktif agar Host langsung membalas tanpa menunggu interval
    executor.execute {
      val probe = JSONObject().apply {
        put("app", APP_TAG)
        put("kind", "discover")
        put("deviceId", localDeviceId)
      }
      sendUdpJson(probe)
    }
  }

  @JavascriptInterface
  fun stopScan() {
    scanning.set(false)
    if (!hosting.get()) {
      try { udpListenSocket?.close() } catch (_: Exception) {}
      udpListenSocket = null
      releaseMulticastLock()
    }
  }

  @JavascriptInterface
  fun hostRoom(code: String, name: String, mapId: String, laps: Int, carId: String, color: String): Boolean {
    stopConnectionOnly()
    hosting.set(false)
    acquireMulticastLock()

    val cleanCode = code.filter { it.isDigit() }.take(4).ifEmpty {
      (1000 + (Math.random() * 9000).toInt()).toString()
    }
    val cleanName = name.trim().take(18).ifEmpty { "Host" }
    currentCode = cleanCode
    isHostRole = true

    return try {
      val server = ServerSocket().apply {
        reuseAddress = true
        bind(InetSocketAddress(TCP_PORT))
      }
      tcpServer = server
      setupHostState(server, cleanCode, cleanName, mapId, laps, carId, color)
      true
    } catch (_: Exception) {
      // Fallback port dinamis jika port default sedang dipakai
      try {
        val server = ServerSocket().apply {
          reuseAddress = true
          bind(InetSocketAddress(0))
        }
        tcpServer = server
        setupHostState(server, cleanCode, cleanName, mapId, laps, carId, color)
        true
      } catch (_: Exception) {
        isHostRole = false
        dispatchJs("status", JSONObject().apply {
          put("text", "Gagal membuka room Wi-Fi lokal.")
          put("ok", false)
          put("connected", false)
        }.toString())
        false
      }
    }
  }

  private fun setupHostState(
    server: ServerSocket,
    code: String,
    name: String,
    mapId: String,
    laps: Int,
    carId: String,
    color: String
  ) {
    hostBeaconData = JSONObject().apply {
      put("app", APP_TAG)
      put("kind", "beacon")
      put("code", code)
      put("name", name)
      put("mapId", mapId)
      put("laps", laps)
      put("carId", carId)
      put("color", color)
      put("port", server.localPort)
      put("deviceId", localDeviceId)
    }
    hosting.set(true)

    // Pastikan listener UDP aktif agar bisa membalas DISCOVER/FIND secara instan
    if (scanning.compareAndSet(false, true)) {
      executor.execute { runUdpListener() }
      executor.execute { runRoomExpiryLoop() }
    }

    // Thread terima koneksi TCP dari Player 2
    executor.execute {
      while (running.get() && hosting.get() && tcpServer === server) {
        try {
          val sock = server.accept()
          sock.tcpNoDelay = true
          attachTcpSocket(sock, asHost = true)
          break
        } catch (_: Exception) {
          break
        }
      }
    }

    // Thread broadcast keberadaan Room otomatis setiap 800ms
    executor.execute {
      while (running.get() && hosting.get() && !connected.get()) {
        val data = hostBeaconData
        if (data != null) {
          sendUdpJson(data)
        }
        try { Thread.sleep(800L) } catch (_: Exception) { break }
      }
    }

    dispatchJs("status", JSONObject().apply {
      put("text", "Room #$code siap! Menunggu teman di Wi-Fi yang sama...")
      put("ok", true)
      put("connected", false)
      put("code", code)
    }.toString())
  }

  @JavascriptInterface
  fun updateHostInfo(mapId: String, laps: Int, name: String, carId: String, color: String) {
    val data = hostBeaconData ?: return
    try {
      data.put("mapId", mapId)
      data.put("laps", laps)
      data.put("name", name.trim().take(18).ifEmpty { "Host" })
      data.put("carId", carId)
      data.put("color", color)
      if (hosting.get() && !connected.get()) {
        executor.execute { sendUdpJson(data) }
      }
    } catch (_: Exception) {
    }
  }

  @JavascriptInterface
  fun joinRoomByIp(hostIp: String, port: Int, code: String) {
    val cleanIp = hostIp.trim()
    val safePort = if (port in 1..65535) port else TCP_PORT
    currentCode = code.filter { it.isDigit() }.take(4)
    isHostRole = false
    pendingFindCode = null

    dispatchJs("status", JSONObject().apply {
      put("text", "Menghubungkan ke Room #${currentCode.ifEmpty { "LAN" }}...")
      put("ok", true)
      put("connected", false)
    }.toString())

    executor.execute {
      try {
        stopConnectionOnly()
        val sock = Socket()
        sock.connect(InetSocketAddress(cleanIp, safePort), 4000)
        sock.tcpNoDelay = true
        attachTcpSocket(sock, asHost = false)
      } catch (_: Exception) {
        dispatchJs("status", JSONObject().apply {
          put("text", "Gagal terhubung ke Room. Pastikan satu jaringan Wi-Fi.")
          put("ok", false)
          put("connected", false)
        }.toString())
      }
    }
  }

  @JavascriptInterface
  fun joinByCode(code: String) {
    val cleanCode = code.filter { it.isDigit() }.take(4)
    if (cleanCode.length != 4) {
      dispatchJs("status", JSONObject().apply {
        put("text", "Masukkan tepat 4 angka kode room.")
        put("ok", false)
        put("connected", false)
      }.toString())
      return
    }

    // Jika room sudah ditemukan lewat auto-discovery, langsung sambungkan!
    val cached = discoveredRooms.values.firstOrNull {
      it.code == cleanCode && (System.currentTimeMillis() - it.lastSeenMs) <= ROOM_TTL_MS
    }
    if (cached != null) {
      joinRoomByIp(cached.hostIp, cached.port, cached.code)
      return
    }

    // Jika belum ada di cache, kirim probe FIND:4827 ke seluruh subnet
    pendingFindCode = cleanCode
    startScan()
    dispatchJs("status", JSONObject().apply {
      put("text", "Mencari Room #$cleanCode di Wi-Fi...")
      put("ok", true)
      put("connected", false)
    }.toString())

    executor.execute {
      val find = JSONObject().apply {
        put("app", APP_TAG)
        put("kind", "find")
        put("code", cleanCode)
        put("deviceId", localDeviceId)
      }
      sendUdpJson(find)
      Thread.sleep(3200L)
      if (pendingFindCode == cleanCode && !connected.get()) {
        pendingFindCode = null
        dispatchJs("status", JSONObject().apply {
          put("text", "Room #$cleanCode tidak ditemukan. Pastikan Host sudah buat room di Wi-Fi yang sama.")
          put("ok", false)
          put("connected", false)
        }.toString())
      }
    }
  }

  @JavascriptInterface
  fun sendMessage(jsonPayload: String): Boolean {
    val writer = tcpWriter ?: return false
    if (!connected.get() || jsonPayload.length > MAX_MSG_LEN) return false
    executor.execute {
      try {
        synchronized(writer) {
          writer.write(jsonPayload)
          writer.write("\n")
          writer.flush()
        }
      } catch (_: Exception) {
        handleDisconnect("Koneksi lawan terputus — digantikan Bot.")
      }
    }
    return true
  }

  @JavascriptInterface
  fun closeRoom() {
    hosting.set(false)
    pendingFindCode = null
    hostBeaconData = null
    isHostRole = false
    currentCode = ""
    stopConnectionOnly()
  }

  private fun stopConnectionOnly() {
    connected.set(false)
    try { tcpWriter?.close() } catch (_: Exception) {}
    tcpWriter = null
    try { tcpSocket?.close() } catch (_: Exception) {}
    tcpSocket = null
    try { tcpServer?.close() } catch (_: Exception) {}
    tcpServer = null
  }

  private fun attachTcpSocket(sock: Socket, asHost: Boolean) {
    tcpSocket = sock
    tcpWriter = BufferedWriter(OutputStreamWriter(sock.getOutputStream(), StandardCharsets.UTF_8))
    connected.set(true)
    isHostRole = asHost

    dispatchJs("connected", JSONObject().apply {
      put("isHost", asHost)
      put("code", currentCode)
    }.toString())

    executor.execute {
      try {
        val reader = BufferedReader(InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8))
        while (running.get() && connected.get() && tcpSocket === sock) {
          val line = reader.readLine() ?: break
          if (line.length > MAX_MSG_LEN) continue
          dispatchJs("message", line)
        }
      } catch (_: Exception) {
      } finally {
        if (tcpSocket === sock) {
          handleDisconnect("Koneksi lawan terputus — otomatis digantikan Bot.")
        }
      }
    }
  }

  private fun handleDisconnect(reason: String) {
    val wasConnected = connected.getAndSet(false)
    try { tcpWriter?.close() } catch (_: Exception) {}
    tcpWriter = null
    try { tcpSocket?.close() } catch (_: Exception) {}
    tcpSocket = null
    if (wasConnected) {
      dispatchJs("disconnected", JSONObject().apply {
        put("reason", reason)
      }.toString())
    }
  }

  private fun runUdpListener() {
    var sock: DatagramSocket? = null
    try {
      sock = DatagramSocket(null).apply {
        reuseAddress = true
        broadcast = true
        soTimeout = 1000
        bind(InetSocketAddress(UDP_PORT))
      }
      udpListenSocket = sock
      val buf = ByteArray(2048)

      while (running.get() && (scanning.get() || hosting.get())) {
        val packet = DatagramPacket(buf, buf.size)
        try {
          sock.receive(packet)
        } catch (_: SocketTimeoutException) {
          continue
        } catch (_: Exception) {
          break
        }

        val text = String(packet.data, 0, packet.length, StandardCharsets.UTF_8)
        val senderIp = packet.address ?: continue
        val msg = try { JSONObject(text) } catch (_: Exception) { continue }
        if (msg.optString("app") != APP_TAG) continue
        if (msg.optString("deviceId") == localDeviceId) continue

        val kind = msg.optString("kind")
        if (kind == "discover" || kind == "find") {
          val data = hostBeaconData
          if (hosting.get() && !connected.get() && data != null) {
            if (kind == "discover" || msg.optString("code") == currentCode) {
              executor.execute { sendUdpJson(data, senderIp) }
            }
          }
        } else if (kind == "beacon") {
          val code = msg.optString("code").filter { it.isDigit() }.take(4)
          val ipStr = senderIp.hostAddress ?: continue
          if (code.length != 4) continue
          val room = DiscoveredRoom(
            code = code,
            name = msg.optString("name", "Host").take(18),
            mapId = msg.optString("mapId", "sirkuit"),
            laps = msg.optInt("laps", 3),
            carId = msg.optString("carId", "hatchback"),
            color = msg.optString("color", "#ef4444"),
            hostIp = ipStr,
            port = msg.optInt("port", TCP_PORT),
            deviceId = msg.optString("deviceId"),
            lastSeenMs = System.currentTimeMillis()
          )
          discoveredRooms[room.deviceId] = room
          pushRoomsList()

          // Jika pemain sedang mencari kode 4 angka tertentu, langsung sambungkan!
          val wanted = pendingFindCode
          if (wanted != null && wanted == code && !connected.get()) {
            pendingFindCode = null
            joinRoomByIp(room.hostIp, room.port, room.code)
          }
        }
      }
    } catch (_: Exception) {
    } finally {
      try { sock?.close() } catch (_: Exception) {}
      if (udpListenSocket === sock) udpListenSocket = null
      scanning.set(false)
    }
  }

  private fun runRoomExpiryLoop() {
    while (running.get() && (scanning.get() || hosting.get())) {
      try { Thread.sleep(1500L) } catch (_: Exception) { break }
      if (discoveredRooms.isNotEmpty()) {
        pushRoomsList()
      }
    }
  }

  fun shutdown() {
    running.set(false)
    closeRoom()
    stopScan()
    try { executor.shutdownNow() } catch (_: Exception) {}
    releaseMulticastLock()
  }

  companion object {
    private const val APP_TAG = "ABRIZAM_LAN"
    private const val UDP_PORT = 45678
    private const val TCP_PORT = 45679
    private const val ROOM_TTL_MS = 3800L
    private const val MAX_MSG_LEN = 8192
  }
}
