package com.agoojiye.ecrans;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Relance l'écran au démarrage de la tablette et après une mise à jour de l'application. */
public class BootReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        try {
            Intent s = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            c.startActivity(s);
        } catch (Exception ignored) { }
    }
}
