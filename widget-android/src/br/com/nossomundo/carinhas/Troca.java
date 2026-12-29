package br.com.nossomundo.carinhas;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.TextView;
import org.json.JSONObject;

/** Caixinha que abre sobre a tela inicial para mudar a minha carinha e dizer o motivo. */
public class Troca extends Activity {
    private static final int[] O = {R.id.o0, R.id.o1, R.id.o2, R.id.o3, R.id.o4, R.id.o5, R.id.o6, R.id.o7, R.id.o8, R.id.o9}, I = {R.id.i0, R.id.i1, R.id.i2, R.id.i3, R.id.i4, R.id.i5, R.id.i6, R.id.i7, R.id.i8, R.id.i9}, T = {R.id.t0, R.id.t1, R.id.t2, R.id.t3, R.id.t4, R.id.t5, R.id.t6, R.id.t7, R.id.t8, R.id.t9};
    private String humor = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b); setContentView(R.layout.troca);
        JSONObject eu = Dados.ultimo(this).optJSONObject("eu"); final String antes = Dados.texto(eu, "m"), motivo = Dados.texto(eu, "x"); final EditText x = (EditText) findViewById(R.id.motivo);
        humor = b != null ? b.getString("humor", antes) : antes; if (b == null) x.setText(motivo);
        for (int k = 0; k < O.length; k++) {
            final String m = Dados.HUMORES[k]; ((ImageView) findViewById(I[k])).setImageResource(Dados.FIGURAS[k]); ((TextView) findViewById(T[k])).setText(m.toLowerCase());
            findViewById(O[k]).setContentDescription(m); findViewById(O[k]).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) {
                if (!m.equals(humor) && x.getText().toString().trim().equals(motivo)) x.setText(m.equals(antes) ? motivo : ""); // carinha nova, motivo novo
                humor = m; marca();
            } });
        }
        marca(); findViewById(R.id.salvar).setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { salva(x.getText().toString().trim()); } });
    }
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putString("humor", humor); }

    private void marca() { for (int k = 0; k < O.length; k++) { boolean s = Dados.HUMORES[k].equals(humor); findViewById(O[k]).setBackgroundResource(s ? R.drawable.branca : R.drawable.lilas); findViewById(O[k]).setSelected(s); } }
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
