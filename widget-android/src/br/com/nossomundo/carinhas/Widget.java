package br.com.nossomundo.carinhas;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONObject;

/** O widget: a carinha da outra pessoa, o motivo e a minha. */
public class Widget extends AppWidgetProvider {
    private static final String ATUALIZAR = "br.com.nossomundo.carinhas.ATUALIZAR";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    @Override public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (ATUALIZAR.equals(i.getAction())) buscaDepois(c);
    }
    @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { for (int id : ids) pinta(c, m, id); Busca.agenda(c); buscaDepois(c); }
    @Override public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle o) { pinta(c, m, id); }
    @Override public void onDisabled(Context c) { Busca.para(c); }

    private void buscaDepois(final Context c) {
        final PendingResult r = goAsync();
        new Thread(new Runnable() { @Override public void run() {
            try { Dados.busca(c); } catch (Exception e) { /* fica o último resultado */ } finally { pintaTodos(c); if (r != null) r.finish(); }
        } }).start();
    }

    private static int linhas(float sobra, float letra, int mais) { return Math.max(1, Math.min(mais, (int) (sobra / (15.6f * letra)))); }

    private static void poe(Context c, RemoteViews v, int onde, String m) { Bitmap b = Figuras.baixada(c, m); if (b != null) v.setImageViewBitmap(onde, b); else v.setImageViewResource(onde, Figuras.reserva(m)); }

    static void pintaTodos(Context c) { AppWidgetManager m = AppWidgetManager.getInstance(c); for (int id : m.getAppWidgetIds(new ComponentName(c, Widget.class))) pinta(c, m, id); }

    private static void pinta(Context c, AppWidgetManager m, int id) {
        Bundle o = m.getAppWidgetOptions(id); boolean deitado = c.getResources().getConfiguration().orientation == 2;
        int w = o.getInt(deitado ? AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0), h = o.getInt(deitado ? AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0);
        if (w <= 0) w = 250; if (h <= 0) h = 150;
        int tela = h >= 270 ? (w >= 250 ? R.layout.grande : R.layout.alto) : w >= 220 ? (h >= 160 ? R.layout.largo : R.layout.faixa) : h >= 135 ? R.layout.pequeno : R.layout.mini;
        RemoteViews v = new RemoteViews(c.getPackageName(), tela);
        boolean pronto = Dados.codigoBom(Dados.codigo(c)) && !Dados.caixa(c).getBoolean("recusado", false);
        JSONObject d = Dados.ultimo(c), ela = d.optJSONObject("ela"), eu = d.optJSONObject("eu");
        if (!pronto) { ela = null; eu = null; }
        String m1 = Dados.texto(ela, "m"), x1 = Dados.texto(ela, "x"), m2 = Dados.texto(eu, "m"), x2 = Dados.texto(eu, "x"), q = Dados.quando(Dados.texto(ela, "em"));
        String nome = !pronto ? "Conectar" : ela == null ? "Nós duas" : Dados.texto(ela, "nome");
        String humor = !pronto ? "toque para começar" : ela == null ? "ela ainda não entrou" : m1.isEmpty() ? "ainda não disse" : m1.toLowerCase() + (q.isEmpty() ? "" : ", " + q);
        String meu = m2.isEmpty() ? "como estou?" : m2.toLowerCase();
        poe(c, v, R.id.ela_img, m1); poe(c, v, R.id.meu_img, m2);
        if (tela != R.layout.mini) v.setTextViewText(R.id.ela_nome, nome);
        float letra = Math.max(1f, c.getResources().getConfiguration().fontScale);
        if (tela == R.layout.mini) { /* só as carinhas */ }
        else if (tela == R.layout.pequeno || tela == R.layout.faixa) { v.setTextViewText(R.id.ela_curto, pronto && !x1.isEmpty() ? x1 : humor); if (tela == R.layout.faixa) v.setInt(R.id.ela_curto, "setMaxLines", linhas(h - 16 - 20 * letra, letra, 4)); }
        else { v.setTextViewText(R.id.ela_humor, humor); v.setTextViewText(R.id.ela_motivo, x1); v.setViewVisibility(R.id.ela_motivo, x1.isEmpty() ? (tela == R.layout.largo ? View.INVISIBLE : View.GONE) : View.VISIBLE); if (tela == R.layout.largo) v.setInt(R.id.ela_motivo, "setMaxLines", linhas(h - 24 - 36 - 17 * letra - 56, letra, 6)); }
        if (tela == R.layout.grande) { v.setTextViewText(R.id.meu_nome, "Eu"); v.setTextViewText(R.id.meu_humor, meu); v.setTextViewText(R.id.meu_motivo, x2); v.setViewVisibility(R.id.meu_motivo, x2.isEmpty() ? View.GONE : View.VISIBLE); }
        else if (tela == R.layout.largo || tela == R.layout.alto) v.setTextViewText(R.id.meu_txt, m2.isEmpty() || (tela == R.layout.largo ? w < 320 : w < 170) ? meu : "Eu, " + meu);
        v.setContentDescription(R.id.ela_img, m1.isEmpty() ? nome : nome + " está " + m1.toLowerCase()); v.setContentDescription(R.id.minha, "Mudar a minha carinha. Agora: " + meu);
        Intent abre = new Intent(c, Inicio.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), troca = new Intent(c, Troca.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(c, 1, abre, FLAGS);
        v.setOnClickPendingIntent(R.id.raiz, pronto ? PendingIntent.getActivity(c, 2, new Intent(Intent.ACTION_VIEW, Uri.parse(Dados.SITE + "#nos")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), FLAGS) : pi);
        v.setOnClickPendingIntent(R.id.minha, pronto ? PendingIntent.getActivity(c, 3, troca, FLAGS) : pi);
        if (tela != R.layout.mini && tela != R.layout.faixa) v.setOnClickPendingIntent(R.id.atualizar, PendingIntent.getBroadcast(c, 4, new Intent(c, Widget.class).setAction(ATUALIZAR), FLAGS));
        m.updateAppWidget(id, v);
    }
}
