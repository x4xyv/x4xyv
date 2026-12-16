package com.x4xyv.madar;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;

/** ودجت مدار بالحجم الكبير. الرسم كله في Widgets. */
public class WidgetLarge extends AppWidgetProvider {

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) {
            Widgets.update(c, m, id, Widgets.LARGE);
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) {
        Widgets.update(c, m, id, Widgets.LARGE);
    }

    @Override
    public void onDeleted(Context c, int[] ids) {
        Widgets.forget(c, ids);
    }
}
