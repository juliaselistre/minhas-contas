package br.com.nossomundo.carinhas;

import android.app.Activity;
import android.graphics.Bitmap;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import org.json.JSONObject;

/** Caixinha que abre sobre a tela inicial para mudar a minha carinha e dizer o motivo. */
public class Troca extends Activity {
    private final java.util.List<View> opcoes = new java.util.ArrayList<View>();
    private String humor = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); setContentView(R.layout.troca);
        JSONObject eu = Dados.ultimo(this).optJSONObject("eu"); final String antes = Dados.texto(eu, "m"), motivo = Dados.texto(eu, "x"); final EditText x = (EditText) findViewById(R.id.motivo);
        humor = b != null ? b.getString("humor", antes) : antes; if (b == null) x.setText(motivo);
        // três por linha; se sobrar uma sozinha, ela entra na linha de cima
        java.util.List<String> l = Figuras.nomes(this); LinearLayout grade = (LinearLayout) findViewById(R.id.grade), linha = null; int naLinha = 0;
        for (int k = 0; k < l.size(); k++) {
            if (linha == null || naLinha == 3 && !(k == l.size() - 1 && l.size() > 3)) { linha = new LinearLayout(this); grade.addView(linha); naLinha = 0; }
            final String m = l.get(k); final View o = getLayoutInflater().inflate(R.layout.opcao, linha, false); linha.addView(o); naLinha++; o.setTag(m); opcoes.add(o);
            ImageView i = (ImageView) o.findViewById(R.id.figura); Bitmap f = Figuras.baixada(this, m); if (f != null) i.setImageBitmap(f); else i.setImageResource(Figuras.reserva(m));
            ((TextView) o.findViewById(R.id.nome)).setText(m.toLowerCase()); o.setContentDescription(m);
            o.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
                if (!m.equals(humor) && x.getText().toString().trim().equals(motivo)) x.setText(m.equals(antes) ? motivo : ""); // carinha nova, motivo novo
                humor = m; marca();
            } });
        }
        marca(); findViewById(R.id.salvar).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { salva(x.getText().toString().trim()); } });
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putString("humor", humor); }

    private void marca() { for (View o : opcoes) { boolean s = humor.equals(o.getTag()); o.setBackgroundResource(s ? R.drawable.branca : R.drawable.lilas); o.setSelected(s); } }
    private void erro(String t) { TextView e = (TextView) findViewById(R.id.erro); e.setText(t); e.setVisibility(View.VISIBLE); }

    private void salva(final String motivo) {
        if (humor.isEmpty()) { erro("Escolha uma carinha."); return; }
        final Button b = (Button) findViewById(R.id.salvar); b.setEnabled(false); b.setText("Salvando…"); final String m = humor;
        new Thread(new Runnable() { @Override public void run() {
            boolean foi = false; try { Dados.muda(getApplicationContext(), m, motivo); foi = true; } catch (Exception e) { /* mostra abaixo */ }
            if (foi) Widget.pintaTodos(getApplicationContext()); final boolean ok = foi;
            runOnUiThread(new Runnable() { @Override public void run() { if (isDestroyed()) return; if (ok) finish(); else { b.setEnabled(true); b.setText("Salvar"); erro("Não consegui salvar. Confira a internet e tente de novo."); } } });
        } }).start();
    }
}
