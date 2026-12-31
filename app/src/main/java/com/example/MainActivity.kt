package com.example

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Bundle
import android.view.Display
import android.view.Surface
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.IOException

/**
 * Activity utama Abrizam Racing.
 * Membungkus game 3D Three.js lokal dari `assets/public/` ke dalam WebView
 * full-screen immersive dengan jembatan sensor giroskop/kemiringan native.
 */
class MainActivity : ComponentActivity(), SensorEventListener {

  private var sensorManager: SensorManager? = null
  private var tiltSensor: Sensor? = null
  private var displayManager: DisplayManager? = null
  private var activeWebView: WebView? = null
  private var lanBridge: LanMultiplayerBridge? = null
  private var lastPushMs: Long = 0L
  private var smoothTilt: Float = 0f

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      val lp = window.attributes
      lp.layoutInDisplayCutoutMode =
        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
      window.attributes = lp
    }
    hideSystemBars()

    // Inisialisasi sensor kemiringan (Giroskop / Gravity / Accelerometer) untuk kontrol setir
    sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
    displayManager = getSystemService(DisplayManager::class.java)
    tiltSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_GRAVITY)
      ?: sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)

    setContent {
      val context = LocalContext.current
      val webView = remember {
        createConfiguredWebView(context.applicationContext)
      }

      DisposableEffect(webView) {
        activeWebView = webView
        onDispose {
          lanBridge?.shutdown()
          lanBridge = null
          activeWebView = null
          webView.stopLoading()
          webView.destroy()
        }
      }

      // Arahkan tombol Back Android ke popup / jeda game di dalam WebView
      BackHandler {
        webView.evaluateJavascript(
          "(window.AbrizamApp && window.AbrizamApp.onBackPressed) ? window.AbrizamApp.onBackPressed() : false;"
        ) { result ->
          if (result != "true") {
            finish()
          }
        }
      }

      AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = {
          webView.apply {
            layoutParams = ViewGroup.LayoutParams(
              ViewGroup.LayoutParams.MATCH_PARENT,
              ViewGroup.LayoutParams.MATCH_PARENT
            )
            loadUrl(START_URL)
          }
        }
      )
    }
  }

  override fun onResume() {
    super.onResume()
    tiltSensor?.let {
      sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME)
    }
  }

  override fun onPause() {
    super.onPause()
    sensorManager?.unregisterListener(this)
  }

  override fun onSensorChanged(event: SensorEvent?) {
    if (event == null || activeWebView == null) return
    val now = System.currentTimeMillis()
    if (now - lastPushMs < 32L) return // ~30 Hz ringan & mulus
    lastPushMs = now

    val rotation = displayManager?.getDisplay(Display.DEFAULT_DISPLAY)?.rotation ?: Surface.ROTATION_0
    val gx = event.values[0]
    val gy = event.values[1]

    // Remap sumbu sesuai orientasi layar HP (portrait / landscape kiri / kanan)
    val rawLateral = when (rotation) {
      Surface.ROTATION_90 -> gy
      Surface.ROTATION_270 -> -gy
      Surface.ROTATION_180 -> gx
      else -> -gx
    }

    // Normalisasi tilt (-5.5 m/s^2 .. +5.5 m/s^2 -> -1.0 .. +1.0) + filter halus
    val normalized = (rawLateral / 5.5f).coerceIn(-1f, 1f)
    smoothTilt = smoothTilt * 0.65f + normalized * 0.35f

    activeWebView?.post {
      activeWebView?.evaluateJavascript(
        "if(window.AbrizamApp && window.AbrizamApp.onNativeTilt){window.AbrizamApp.onNativeTilt(${"%.4f".format(java.util.Locale.US, smoothTilt)});}",
        null
      )
    }
  }

  override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
    // Tidak diperlukan
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    if (hasFocus) hideSystemBars()
  }

  private fun hideSystemBars() {
    WindowCompat.setDecorFitsSystemWindows(window, false)
    val controller = WindowInsetsControllerCompat(window, window.decorView)
    controller.systemBarsBehavior =
      WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    controller.hide(WindowInsetsCompat.Type.systemBars())
  }

  @SuppressLint("SetJavaScriptEnabled")
  private fun createConfiguredWebView(appContext: Context): WebView {
    return WebView(appContext).apply {
      setBackgroundColor(Color.parseColor("#091835"))
      isHorizontalScrollBarEnabled = false
      isVerticalScrollBarEnabled = false
      overScrollMode = WebView.OVER_SCROLL_NEVER

      settings.apply {
        javaScriptEnabled = true
        domStorageEnabled = true
        mediaPlaybackRequiresUserGesture = false
        cacheMode = WebSettings.LOAD_DEFAULT
        allowFileAccess = false
        allowContentAccess = false
        setSupportZoom(false)
        builtInZoomControls = false
        displayZoomControls = false
        useWideViewPort = true
        loadWithOverviewMode = true
      }

      webChromeClient = WebChromeClient()
      webViewClient = LocalAssetWebViewClient(appContext)
      val bridge = LanMultiplayerBridge(appContext, this)
      lanBridge = bridge
      addJavascriptInterface(bridge, "AndroidLan")
    }
  }

  /**
   * Menyajikan file dari `assets/public/` lewat origin HTTPS virtual lokal
   * (`https://appassets.androidplatform.net/`).
   */
  private class LocalAssetWebViewClient(
    private val context: Context
  ) : WebViewClient() {

    override fun shouldInterceptRequest(
      view: WebView?,
      request: WebResourceRequest?
    ): WebResourceResponse? {
      val uri = request?.url ?: return null
      if (uri.scheme != "https" || uri.host != VIRTUAL_HOST) {
        return super.shouldInterceptRequest(view, request)
      }

      val rawPath = (uri.path ?: "/").removePrefix("/").ifEmpty { "index.html" }
      if (rawPath.contains("..")) return null
      val assetPath = "public/$rawPath"

      return try {
        val stream = context.assets.open(assetPath)
        val mime = guessMimeType(rawPath)
        WebResourceResponse(mime, "UTF-8", stream)
      } catch (_: IOException) {
        WebResourceResponse(
          "text/plain",
          "UTF-8",
          404,
          "Not Found",
          emptyMap(),
          "".byteInputStream()
        )
      }
    }

    private fun guessMimeType(path: String): String {
      return when (path.substringAfterLast('.', "").lowercase()) {
        "html", "htm" -> "text/html"
        "js", "mjs" -> "application/javascript"
        "css" -> "text/css"
        "json" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        "mp3" -> "audio/mpeg"
        "ogg" -> "audio/ogg"
        "wav" -> "audio/wav"
        "wasm" -> "application/wasm"
        else -> "application/octet-stream"
      }
    }
  }

  companion object {
    private const val VIRTUAL_HOST = "appassets.androidplatform.net"
    private const val START_URL = "https://$VIRTUAL_HOST/index.html"
  }
}
