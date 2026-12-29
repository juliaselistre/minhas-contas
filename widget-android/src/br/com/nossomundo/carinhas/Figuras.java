package br.com.nossomundo.carinhas;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/** As carinhas. As que vieram no app funcionam sem internet; as novas chegam pelo site, sem instalar de novo. */
final class Figuras {
    private static final String PASTA = Dados.SITE + "baixar/carinhas/";
    private static final String[] NOMES = {"Feliz", "Animada", "Calma", "Apaixonada", "Cansada", "Ansiosa", "Triste", "Irritada", "Safada", "Arisca"};
    private static final int[] NOAPP = {R.drawable.h_feliz, R.drawable.h_animada, R.drawable.h_calma, R.drawable.h_apaixonada, R.drawable.h_cansada, R.drawable.h_ansiosa, R.drawable.h_triste, R.drawable.h_irritada, R.drawable.h_safada, R.drawable.h_arisca};

    /** n: nome; a: arquivo; v: versão do desenho (1 é a que veio no app). */
    static final class Item { final String n, a; final int v; Item(String n, String a, int v) { this.n = n; this.a = a; this.v = v; } }

    static int noApp(String m) { for (int i = 0; i < NOMES.length; i++) if (NOMES[i].equals(m)) return NOAPP[i]; return 0; }

    private static File pasta(Context c) { File f = new File(c.getFilesDir(), "carinhas"); f.mkdirs(); return f; }
    private static File arquivo(Context c, Item i) { return new File(pasta(c), i.a + "-" + i.v + ".png"); }

    static List<Item> le(String s) {
        List<Item> r = new ArrayList<Item>();
        try {
            JSONArray l = new JSONObject(s).getJSONArray("L");
            for (int k = 0; k < l.length() && k < 60; k++) { JSONObject o = l.getJSONObject(k); String n = o.optString("n"), a = o.optString("a"); int v = o.optInt("v", 1); if (n.length() > 0 && n.length() <= 24 && a.matches("[a-z]{2,24}") && v > 0) r.add(new Item(n, a, v)); }
        } catch (Exception e) { r.clear(); }
        return r;
    }
    private static List<Item> guardada(Context c) { try { return le(new String(leTudo(new FileInputStream(new File(pasta(c), "lista.json")), 50000), "UTF-8")); } catch (Exception e) { return new ArrayList<Item>(); } }

    /** Nomes na ordem de escolher: só os que dá para desenhar agora. */
    static List<String> nomes(Context c) {
        List<String> r = new ArrayList<String>();
        for (Item i : guardada(c)) if (!r.contains(i.n) && (noApp(i.n) != 0 || arquivo(c, i).exists())) r.add(i.n);
        for (String n : NOMES) if (!r.contains(n)) r.add(n);
        return r;
    }

    /** O desenho baixado, ou null para usar o que veio no app. */
    static Bitmap baixada(Context c, String m) {
        for (Item i : guardada(c)) if (i.n.equals(m) && (i.v > 1 || noApp(m) == 0)) { File f = arquivo(c, i); return f.exists() ? BitmapFactory.decodeFile(f.getPath()) : null; }
        return null;
    }
    static int reserva(String m) { int r = noApp(m); return r != 0 ? r : R.drawable.h_nada; }

    private static boolean falta(Context c, String m) { return !m.isEmpty() && noApp(m) == 0 && baixada(c, m) == null; }

    /** Confere a lista a cada 6 horas, ou já, se alguém está com uma carinha que este aparelho não conhece. */
    static void atualiza(Context c) {
        JSONObject d = Dados.ultimo(c); boolean pressa = falta(c, Dados.texto(d.optJSONObject("ela"), "m")) || falta(c, Dados.texto(d.optJSONObject("eu"), "m"));
        long agora = System.currentTimeMillis(), antes = Dados.caixa(c).getLong("lista_em", 0), passou = Math.abs(agora - antes);
        if (passou < (pressa ? 5 * 60000L : 6 * 3600000L)) return;
        try {
            byte[] b = baixa("lista.json", 50000); List<Item> l = le(new String(b, "UTF-8")); if (l.isEmpty()) return;
            boolean tudo = true;
            for (Item i : l) { if (i.v == 1 && noApp(i.n) != 0 || arquivo(c, i).exists()) continue;
                try { byte[] p = baixa(i.a + ".png?v=" + i.v, 400000); BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true; BitmapFactory.decodeByteArray(p, 0, p.length, o); if (o.outWidth < 1 || o.outWidth > 512 || o.outHeight < 1 || o.outHeight > 512) throw new IOException("figura"); grava(arquivo(c, i), p); } catch (Exception e) { tudo = false; } }
            grava(new File(pasta(c), "lista.json"), b);
            if (tudo) Dados.caixa(c).edit().putLong("lista_em", agora).apply();
        } catch (Exception e) { /* tenta na próxima */ }
    }

    private static void grava(File f, byte[] b) throws IOException { File t = new File(f.getPath() + ".tmp"); FileOutputStream o = new FileOutputStream(t); try { o.write(b); } finally { o.close(); } if (!t.renameTo(f)) throw new IOException("gravar"); }
    private static byte[] leTudo(InputStream i, int max) throws IOException { try { ByteArrayOutputStream o = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n; while ((n = i.read(b)) > 0) { o.write(b, 0, n); if (o.size() > max) throw new IOException("grande"); } return o.toByteArray(); } finally { i.close(); } }
    private static byte[] baixa(String nome, int max) throws IOException {
        HttpURLConnection h = (HttpURLConnection) new URL(PASTA + nome).openConnection();
        try { h.setConnectTimeout(5000); h.setReadTimeout(5000); h.setUseCaches(false); h.setInstanceFollowRedirects(false); if (h.getResponseCode() != 200) throw new IOException("site"); return leTudo(h.getInputStream(), max); } finally { h.disconnect(); }
    }
}
