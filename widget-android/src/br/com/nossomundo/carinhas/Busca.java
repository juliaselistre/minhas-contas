package br.com.nossomundo.carinhas;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Busca a carinha a cada 15 minutos, o menor intervalo que o Android aceita. */
public class Busca extends JobService {
    private static final int ID = 7;
    static void agenda(Context c) {
        JobScheduler s = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        for (JobInfo j : s.getAllPendingJobs()) if (j.getId() == ID) return;
        s.schedule(new JobInfo.Builder(ID, new ComponentName(c, Busca.class)).setPeriodic(15 * 60 * 1000L).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    }
    static void para(Context c) { ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).cancel(ID); }

    @Override public boolean onStartJob(final JobParameters p) {
        new Thread(new Runnable() { @Override public void run() {
            try { Dados.busca(Busca.this); } catch (Exception e) { /* tenta na próxima */ }
            Widget.pintaTodos(Busca.this); jobFinished(p, false);
        } }).start();
        return true;
    }
    @Override public boolean onStopJob(JobParameters p) { return false; }
}
