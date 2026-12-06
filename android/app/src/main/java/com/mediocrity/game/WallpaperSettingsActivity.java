package com.mediocrity.game;

import android.app.Activity;
import android.app.WallpaperManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Minimal settings screen for the live wallpaper: a hint and a button to the chooser. */
public class WallpaperSettingsActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        int pad = (int) (24 * getResources().getDisplayMetrics().density);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setPadding(pad, pad, pad, pad);

        TextView hint = new TextView(this);
        hint.setText(R.string.wallpaper_settings_hint);
        hint.setTextSize(16);
        hint.setGravity(Gravity.CENTER);
        root.addView(hint);

        Button open = new Button(this);
        open.setText(android.R.string.ok);
        open.setOnClickListener(v -> openChooser());
        root.addView(open);

        setContentView(root);
    }

    private void openChooser() {
        Intent chooser = new Intent(WallpaperManager.ACTION_CHANGE_LIVE_WALLPAPER);
        chooser.putExtra(WallpaperManager.EXTRA_LIVE_WALLPAPER_COMPONENT,
                new ComponentName(this, "com.mediocrity.game.ZenWallpaperService"));
        try {
            startActivity(chooser);
        } catch (ActivityNotFoundException e) {
            startActivity(new Intent(WallpaperManager.ACTION_LIVE_WALLPAPER_CHOOSER));
        }
    }
}
