package com.agoojiye.ecrans;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Reçoit le résultat de l'installation d'une nouvelle version. */
public class InstallReceiver extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -1);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) { confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(confirm); }
        } else if (st != PackageInstaller.STATUS_SUCCESS && MainActivity.inst != null) {
            String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
            MainActivity.inst.jsCall("agjOnUpdate", "{\"state\":\"error\",\"msg\":\"installation refusée : " + (m == null ? st : m.replace("\"", "'")) + "\"}");
        }
    }
}
