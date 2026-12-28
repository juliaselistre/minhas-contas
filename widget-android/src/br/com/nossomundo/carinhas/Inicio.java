package br.com.nossomundo.carinhas;

import android.app.Activity;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/** Conecta este celular e ajuda a pôr o widget na tela. */
public class Inicio extends Activity {
    private TextView titulo, texto; private Button um, dois; private EditText campo;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); setContentView(R.layout.inicio);
        titulo = (TextView) findViewById(R.id.titulo); texto = (TextView) findViewById(R.id.texto); um = (Button) findViewById(R.id.principal); dois = (Button) findViewById(R.id.segundo); campo = (EditText) findViewById(R.id.codigo);
        if (b != null || !chegou(getIntent())) mostra();
    }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); if (!chegou(i)) mostra(); }

    private boolean chegou(Intent i) {
        Uri u = i == null ? null : i.getData(); if (u == null || !"nossomundo".equals(u.getScheme()) || !u.isHierarchical()) return false;
        String k = u.getQueryParameter("c"); if (!Dados.codigoBom(k)) return false; confere(k); return true;
    }
    private void poe(String t, String x, String a, View.OnClickListener fa, String b, View.OnClickListener fb, boolean c) {
        titulo.setText(t); texto.setText(x); um.setText(a); um.setOnClickListener(fa); um.setVisibility(a == null ? View.GONE : View.VISIBLE); dois.setText(b); dois.setOnClickListener(fb); dois.setVisibility(b == null ? View.GONE : View.VISIBLE); campo.setVisibility(c ? View.VISIBLE : View.GONE);
    }
    private final View.OnClickListener site = new View.OnClickListener() { @Override public void onClick(View v) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Dados.SITE + "#perfil"))); } catch (Exception e) { texto.setText("Abra o Nosso Mundo no navegador."); } } };

    private void mostra() {
        if (Dados.codigoBom(Dados.codigo(this)) && !Dados.caixa(this).getBoolean("recusado", false)) {
            poe("Tudo pronto, " + Dados.texto(Dados.ultimo(this).optJSONObject("eu"), "nome"), "Agora é só pôr o widget na tela inicial.", "Pôr na tela inicial", new View.OnClickListener() { @Override public void onClick(View v) { fixa(); } }, "Mudar a minha carinha", new View.OnClickListener() { @Override public void onClick(View v) { startActivity(new Intent(Inicio.this, Troca.class)); } }, false);
        } else poe("Falta conectar", "No Nosso Mundo, abra o Perfil e toque em Conectar este celular.", "Abrir o Nosso Mundo", site, "Conectar com o código colado", new View.OnClickListener() { @Override public void onClick(View v) {
            Matcher m = Pattern.compile("[0-9a-f]{40}").matcher(campo.getText().toString()); if (m.find()) confere(m.group()); else texto.setText("Este código não parece certo. Copie de novo no Perfil do Nosso Mundo.");
        } }, true);
    }
    /** Mostra de quem é o código antes de guardar. */
    private void confere(final String k) {
        poe("Conferindo…", "", null, null, null, null, false);
        new Thread(new Runnable() { @Override public void run() {
            JSONObject d = null; String e = "Não consegui conferir. Veja se há internet e tente de novo."; try { d = Dados.fala(k, null); } catch (Dados.Recusado r) { e = "Este código não vale mais. Gere outro no Perfil do Nosso Mundo."; } catch (Exception x) { /* mensagem acima */ }
            final JSONObject r = d; final String erro = e;
            runOnUiThread(new Runnable() { @Override public void run() {
                if (isDestroyed()) return; if (r == null) { mostra(); texto.setText(erro); return; }
                poe("Este celular é de " + Dados.texto(r.optJSONObject("eu"), "nome") + "?", "O widget vai mostrar e trocar a carinha dessa conta. Só confirme se foi você que pediu.", "Sim, conectar", new View.OnClickListener() { @Override public void onClick(View v) { Dados.conecta(Inicio.this, k, r); campo.setText(""); Busca.agenda(Inicio.this); Widget.pintaTodos(Inicio.this); mostra(); } }, "Não", new View.OnClickListener() { @Override public void onClick(View v) { mostra(); } }, false);
            } });
        } }).start();
    }
    private void fixa() {
        try { // existe desde o Android 8
            AppWidgetManager m = AppWidgetManager.getInstance(this);
            if ((Boolean) AppWidgetManager.class.getMethod("isRequestPinAppWidgetSupported").invoke(m) && (Boolean) AppWidgetManager.class.getMethod("requestPinAppWidget", ComponentName.class, Bundle.class, PendingIntent.class).invoke(m, new ComponentName(this, Widget.class), null, null)) return;
        } catch (Exception e) { /* explica abaixo */ }
        texto.setText("Segure o dedo num espaço vazio da tela inicial, toque em Widgets e procure por Nossas carinhas.");
    }
}
