package work.joaquin.mano

import android.app.Activity
import android.app.AlertDialog
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Bundle
import android.provider.MediaStore
import android.text.format.DateFormat
import android.util.Size
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import kotlin.concurrent.thread
import kotlin.math.ceil
import kotlin.math.max

/** «Revisar fotos» on the home screen, as on the iPhone (CocoWidget.swift): one of the
 * person's favourites as a Polaroid, another every hour, and four buttons that open CocoWash
 * with the last hour, day, week or month. The photo is read and drawn here, on the phone;
 * nothing is copied or sent. Without favourites or permission, Coqui poses instead. */
class CocoReviewWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        thread(name = "coco-widget") {
            try { ids.forEach { manager.updateAppWidget(it, views(context, it)) } }
            catch (e: Exception) { devLog("COCOWASH_WIDGET failed=${e.javaClass.simpleName}") }
            finally { pending?.finish() }
        }
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        options(context).edit().apply { ids.forEach { remove(coquiKey(it)) } }.apply()
    }

    private fun views(context: Context, id: Int): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_review)
        val title = context.getString(R.string.widget_review)
        val favorite = if (options(context).getBoolean(coquiKey(id), false)) null else favorite(context)
        views.setImageViewBitmap(R.id.widget_photo, polaroid(context, favorite))
        views.setContentDescription(R.id.widget_photo, title)
        views.setOnClickPendingIntent(android.R.id.background, open(context, 0, null))
        BUTTONS.entries.forEachIndexed { index, (range, button) ->
            val word = context.getString(button.text)
            views.setViewVisibility(button.plain, View.GONE)
            views.setImageViewBitmap(button.word, sticker(context, word))
            views.setContentDescription(button.box, "$title: $word")
            views.setOnClickPendingIntent(button.box, open(context, index + 1, range))
        }
        return views
    }

    // One request code per button: Android ignores extras when it compares pending intents.
    private fun open(context: Context, code: Int, range: String?): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (range != null) intent.putExtra(RANGE, range)
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    private class Photo(val bitmap: Bitmap, val taken: Long)

    /** A favourite at random, from the system's own small thumbnail. Screenshots stay out:
     * they may show anything. */
    private fun favorite(context: Context): Photo? = try {
        val collection = MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
        val columns = arrayOf(MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DATE_TAKEN, MediaStore.MediaColumns.DATE_ADDED, MediaStore.MediaColumns.RELATIVE_PATH)
        val found = ArrayList<Pair<Long, Long>>()
        context.contentResolver.query(collection, columns, "${MediaStore.MediaColumns.IS_FAVORITE} = 1", null, null)?.use { c ->
            while (c.moveToNext()) {
                if ((c.getString(3) ?: "").contains("screenshot", ignoreCase = true)) continue
                found += c.getLong(0) to (if (c.isNull(1) || c.getLong(1) <= 0) c.getLong(2) * 1000 else c.getLong(1))
            }
        }
        found.shuffled().take(ATTEMPTS).firstNotNullOfOrNull { (id, taken) ->
            try { Photo(context.contentResolver.loadThumbnail(ContentUris.withAppendedId(collection, id), Size(384, 408), null), taken) }
            catch (e: Exception) { null }
        }
    } catch (e: SecurityException) { null }

    /** The app's Polaroid, 108 × 132 units with room around it for the tilt and the shadow. */
    private fun polaroid(context: Context, photo: Photo?): Bitmap {
        val source = photo?.bitmap ?: BitmapFactory.decodeResource(context.resources, R.drawable.widget_coqui_photo)
        val out = Bitmap.createBitmap((WIDTH * SCALE).toInt(), (HEIGHT * SCALE).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        canvas.scale(SCALE, SCALE)
        canvas.rotate(-3f, WIDTH / 2, HEIGHT / 2)
        canvas.translate((WIDTH - 108f) / 2, (HEIGHT - 132f) / 2)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        paint.color = CARD
        paint.setShadowLayer(3f, 0f, 1.5f, 0x40000000)
        canvas.drawRoundRect(RectF(0f, 0f, 108f, 132f), 4f, 4f, paint)
        paint.clearShadowLayer()
        val window = RectF(6f, 6f, 102f, 108f)
        val fill = max(window.width() / source.width, window.height() / source.height)
        canvas.save()
        canvas.clipRect(window)
        canvas.drawBitmap(source, Matrix().apply {
            setScale(fill, fill)
            // A little above the centre: that is where faces are in a portrait.
            postTranslate(window.left + (window.width() - source.width * fill) / 2, window.top + (window.height() - source.height * fill) * .4f)
        }, paint)
        canvas.restore()
        val locale = context.resources.configuration.locales[0]
        val caption = if (photo == null) "CocoWash" else SimpleDateFormat(DateFormat.getBestDateTimePattern(locale, "dMMMyyyy"), locale).format(Date(photo.taken))
        paint.color = INK
        paint.typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
        paint.textAlign = Paint.Align.CENTER
        paint.textSize = 11f
        val room = paint.measureText(caption)
        if (room > 96f) paint.textSize = 11f * 96f / room
        canvas.drawText(caption, 54f, 124f, paint)
        return out
    }

    /** White letters with an ink contour, as on every pastel button of the app: a widget
     * cannot stroke its text, so the word is drawn here. */
    private fun sticker(context: Context, word: String): Bitmap {
        val metrics = context.resources.displayMetrics
        val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            typeface = Typeface.DEFAULT_BOLD
            textSize = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, 15f, metrics)
            // Finer for joined Arabic letters and dense kanji, which would fill up.
            strokeWidth = (if (context.resources.configuration.locales[0].language in listOf("ar", "ja")) 2f else 3f) * metrics.density
            strokeJoin = Paint.Join.ROUND
        }
        val line = paint.fontMetrics
        val edge = paint.strokeWidth
        val out = Bitmap.createBitmap(ceil(paint.measureText(word) + edge * 2).toInt(), ceil(line.descent - line.ascent + edge).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        paint.style = Paint.Style.STROKE
        paint.color = INK
        canvas.drawText(word, edge, edge / 2 - line.ascent, paint)
        paint.style = Paint.Style.FILL
        paint.color = CARD
        canvas.drawText(word, edge, edge / 2 - line.ascent, paint)
        return out
    }

    private class Button(val box: Int, val plain: Int, val word: Int, val text: Int)

    companion object {
        const val RANGE = "work.joaquin.mano.REVIEW_RANGE"
        private const val ATTEMPTS = 12
        private const val WIDTH = 120f
        private const val HEIGHT = 144f
        private const val SCALE = 3f
        private val CARD = Color.rgb(255, 253, 247)
        private val INK = Color.rgb(37, 59, 52)
        private val BUTTONS = linkedMapOf(
            "1h" to Button(R.id.widget_1h, R.id.widget_1h_plain, R.id.widget_1h_word, R.string.widget_1h),
            "24h" to Button(R.id.widget_24h, R.id.widget_24h_plain, R.id.widget_24h_word, R.string.widget_24h),
            "7d" to Button(R.id.widget_7d, R.id.widget_7d_plain, R.id.widget_7d_word, R.string.widget_7d),
            "30d" to Button(R.id.widget_30d, R.id.widget_30d_plain, R.id.widget_30d_word, R.string.widget_30d),
        )

        private fun options(context: Context) = context.getSharedPreferences("coco_widget", Context.MODE_PRIVATE)
        private fun coquiKey(id: Int) = "coqui_$id"
        fun showCoqui(context: Context, id: Int, coqui: Boolean) = options(context).edit().putBoolean(coquiKey(id), coqui).apply()

        /** After using the app (a new favourite, a permission): the next photo, without waiting an hour. */
        fun refresh(context: Context) {
            val ids = AppWidgetManager.getInstance(context)?.getAppWidgetIds(ComponentName(context, CocoReviewWidget::class.java)) ?: return
            if (ids.isEmpty()) return
            context.sendBroadcast(Intent(context, CocoReviewWidget::class.java).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
        }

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

/** Touch and hold the widget › settings: the person's favourites, or Coqui. */
class CocoWidgetOptions : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent?.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        val answer = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
        setResult(RESULT_CANCELED, answer)
        if (id == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
            .setTitle(R.string.widget_review)
            .setItems(arrayOf(getString(R.string.widget_favorites), getString(R.string.widget_coqui))) { _, which ->
                CocoReviewWidget.showCoqui(this, id, which == 1)
                setResult(RESULT_OK, answer)
                CocoReviewWidget.refresh(this)
            }
            .setOnDismissListener { finish() }
            .show()
    }
}
