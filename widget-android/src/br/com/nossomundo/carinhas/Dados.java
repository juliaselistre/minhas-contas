package br.com.nossomundo.carinhas;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONObject;

/** Conversa com o servidor e guarda o último resultado neste aparelho. */
final class Dados {
    static final String SITE = "https://juliaselistre.github.io/minhas-contas/";
    private static final String SERVIDOR = "https://bsglhszentqyoalykznc.supabase.co/functions/v1/nosso-mundo?w=";
    static final String[] HUMORES = {"Feliz", "Animada", "Calma", "Apaixonada", "Cansada", "Ansiosa", "Triste", "Irritada", "Safada", "Arisca"};
    static final int[] FIGURAS = {R.drawable.h_feliz, R.drawable.h_animada, R.drawable.h_calma, R.drawable.h_apaixonada, R.drawable.h_cansada, R.drawable.h_ansiosa, R.drawable.h_triste, R.drawable.h_irritada, R.drawable.h_safada, R.drawable.h_arisca};

    static final class Recusado extends IOException { Recusado() { super("codigo"); } }

    static SharedPreferences caixa(Context c) { return c.getSharedPreferences("carinhas", Context.MODE_PRIVATE); }
    static String codigo(Context c) { return caixa(c).getString("codigo", ""); }
    static boolean codigoBom(String s) { return s != null && s.matches("[0-9a-f]{40}"); }

    static JSONObject ultimo(Context c) { try { return new JSONObject(caixa(c).getString("dados", "{}")); } catch (Exception e) { return new JSONObject(); } }

    static void conecta(Context c, String codigo, JSONObject d) { caixa(c).edit().putString("codigo", codigo).putString("dados", d.toString()).putBoolean("recusado", false).commit(); }
    static void desconecta(Context c) { caixa(c).edit().clear().commit(); }

    /** Busca com o código guardado e atualiza a cópia local. */
    static void busca(Context c) throws Exception {
        String k = codigo(c); if (!codigoBom(k)) return;
        try { JSONObject d = fala(k, null); if (k.equals(codigo(c))) caixa(c).edit().putString("dados", d.toString()).putBoolean("recusado", false).commit(); }
        catch (Recusado e) { if (k.equals(codigo(c))) caixa(c).edit().putBoolean("recusado", true).commit(); throw e; }
    }

    static void muda(Context c, String humor, String motivo) throws Exception {
        JSONObject b = new JSONObject(); b.put("m", humor); b.put("x", motivo); String k = codigo(c);
        JSONObject d = fala(k, b); caixa(c).edit().putString("dados", d.toString()).commit();
    }

    static JSONObject fala(String codigo, JSONObject corpo) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(SERVIDOR + codigo).openConnection();
        try {
            h.setConnectTimeout(8000); h.setReadTimeout(8000); h.setUseCaches(false); h.setInstanceFollowRedirects(false);
            if (corpo != null) { h.setRequestMethod("POST"); h.setDoOutput(true); h.setRequestProperty("Content-Type", "application/json"); h.getOutputStream().write(corpo.toString().getBytes("UTF-8")); }
            int s = h.getResponseCode(); if (s == 404) throw new Recusado(); if (s != 200) throw new IOException("servidor " + s);
            InputStream i = h.getInputStream(); ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
            while ((n = i.read(b)) > 0) { o.write(b, 0, n); if (o.size() > 100000) throw new IOException("grande"); }
            JSONObject d = new JSONObject(o.toString("UTF-8")); if (d.optJSONObject("eu") == null) throw new IOException("resposta"); return d;
        } finally { h.disconnect(); }
    }

    static String texto(JSONObject p, String k) { return p == null || p.isNull(k) ? "" : p.optString(k, "").trim(); }
    static int figura(String m) { for (int i = 0; i < HUMORES.length; i++) if (HUMORES[i].equals(m)) return FIGURAS[i]; return R.drawable.h_nada; }

    /** "22:10" se foi hoje, "ontem" ou "23/11". */
    static String quando(String em) {
        if (em.length() < 19) return "";
        try {
            SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US); f.setTimeZone(TimeZone.getTimeZone("UTC")); Date t = f.parse(em.substring(0, 19));
            Calendar hoje = Calendar.getInstance(), dia = Calendar.getInstance(); dia.setTime(t);
            if (mesmo(hoje, dia)) return new SimpleDateFormat("HH:mm", Locale.US).format(t);
            hoje.add(Calendar.DAY_OF_YEAR, -1); return mesmo(hoje, dia) ? "ontem" : new SimpleDateFormat("dd/MM", Locale.US).format(t);
        } catch (Exception e) { return ""; }
    }
    private static boolean mesmo(Calendar a, Calendar b) { return a.get(Calendar.YEAR) == b.get(Calendar.YEAR) && a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR); }
}
