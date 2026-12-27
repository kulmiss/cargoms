package com.cargoms.driver

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // The server sends trip alerts to the channel "trips". HIGH = it rings and shows on top of the screen.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel("trips", "Trips", NotificationManager.IMPORTANCE_HIGH)
            channel.description = "New, changed and cancelled trips"
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
    }
}
