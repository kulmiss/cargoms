package com.cargoms.driver

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioManager
import android.media.RingtoneManager
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.VibrationEffect
import android.os.Vibrator
import android.view.WindowManager
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity : FlutterActivity() {
    private var tones: ToneGenerator? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The server sends trip alerts to the channel "trips". HIGH = it rings and shows on top of the screen.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel("trips", "Trips", NotificationManager.IMPORTANCE_HIGH)
            channel.description = "New, changed and cancelled trips"
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }

    // Flutter has no alert sound on Android: its "alert" is silent. So the app makes its own sounds here.
    override fun configureFlutterEngine(flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)
        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, "cargoms/signal").setMethodCallHandler { call, result ->
            try {
                signal(call.method)
            } catch (e: RuntimeException) {
                // A phone that cannot make this sound now (for example in a call). The screen shows it too.
            }
            result.success(null)
        }
    }

    /** All sounds follow the notification volume, so a silent phone stays silent. The vibration comes anyway. */
    private fun signal(what: String) {
        when (what) {
            "ok" -> {
                vibrate(60)
                tone(ToneGenerator.TONE_PROP_BEEP, 120)
            }
            "no" -> {
                vibrate(500)
                tone(ToneGenerator.TONE_CDMA_ABBR_ALERT, 500)
            }
            "screenOn" -> window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            "screenNormal" -> window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            "alert" -> {
                vibrate(400)
                val sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                RingtoneManager.getRingtone(applicationContext, sound)?.play()
            }
        }
    }

    private fun tone(tone: Int, millis: Int) {
        val t = tones ?: ToneGenerator(AudioManager.STREAM_NOTIFICATION, ToneGenerator.MAX_VOLUME).also { tones = it }
        t.startTone(tone, millis)
    }

    @Suppress("DEPRECATION") // the new way needs Android 12
    private fun vibrate(millis: Long) {
        val v = getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            v.vibrate(VibrationEffect.createOneShot(millis, VibrationEffect.DEFAULT_AMPLITUDE))
        } else {
            v.vibrate(millis)
        }
    }

    override fun onDestroy() {
        tones?.release()
        tones = null
        super.onDestroy()
    }
}
