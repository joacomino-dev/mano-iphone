package work.joaquin.mano

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/** «Revisar fotos» on the home screen, as on the iPhone (CocoWidget.swift): each button opens
 * CocoWash with the last hour, day, week or month. It shows no photo and reads nothing. */
class CocoReviewWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val views = RemoteViews(context.packageName, R.layout.widget_review)
        views.setOnClickPendingIntent(android.R.id.background, open(context, 0, null))
        BUTTONS.entries.forEachIndexed { index, (range, button) ->
            views.setOnClickPendingIntent(button, open(context, index + 1, range))
        }
        manager.updateAppWidget(ids, views)
    }

    // One request code per button: Android ignores extras when it compares pending intents.
    private fun open(context: Context, code: Int, range: String?): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (range != null) intent.putExtra(RANGE, range)
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    companion object {
        const val RANGE = "work.joaquin.mano.REVIEW_RANGE"
        private val BUTTONS = linkedMapOf("1h" to R.id.widget_1h, "24h" to R.id.widget_24h, "7d" to R.id.widget_7d, "30d" to R.id.widget_30d)

        /** The button that opened the app, once: a recreated activity or a return from
         * Recents carries the same intent and must not filter again. */
        fun take(intent: Intent?): String? {
            if (intent == null || intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return null
            val range = intent.getStringExtra(RANGE) ?: return null
            intent.removeExtra(RANGE)
            return range.takeIf { it in BUTTONS }
        }
    }
}
