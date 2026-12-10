package com.azmet.weather;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONObject;

public class WidgetGalleryActivity extends Activity {
    private static final int BG=0xFF050B18, PANEL=0xFF0B1B2D, TEXT=0xFFF2F8FF, MUTED=0xFF9CB5CC, BLUE=0xFF7DD3FC, LINE=0xFF24435F;
    private final Handler handler=new Handler();
    private LinearLayout list;
    private TextView updated;
    private final Runnable updater=new Runnable(){@Override public void run(){renderCards();handler.postDelayed(this,30000);}};

    @Override protected void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setStatusBarColor(BG);getWindow().setNavigationBarColor(BG);
        WeatherWorker.enqueueNow(this);
        buildScreen();
        renderCards();
    }
    @Override protected void onResume(){super.onResume();handler.removeCallbacks(updater);handler.postDelayed(updater,30000);}
    @Override protected void onPause(){handler.removeCallbacks(updater);super.onPause();}

    private void buildScreen(){
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setBackgroundColor(BG);
        LinearLayout top=new LinearLayout(this);top.setGravity(Gravity.CENTER_VERTICAL);top.setPadding(dp(18),dp(17),dp(18),dp(13));
        TextView back=label("‹",34,BLUE,true);back.setGravity(Gravity.CENTER);top.addView(back,new LinearLayout.LayoutParams(dp(42),dp(44)));back.setOnClickListener(v->finish());
        LinearLayout heading=new LinearLayout(this);heading.setOrientation(LinearLayout.VERTICAL);heading.setPadding(dp(8),0,0,0);
        heading.addView(label("AZMET WEATHER®",15,TEXT,true));
        heading.addView(label("WIDGET STUDIO · 40 TASARIM",9,BLUE,true));
        top.addView(heading,new LinearLayout.LayoutParams(0,-2,1));
        TextView refresh=label("↻ YENİLE",11,BLUE,true);refresh.setPadding(dp(12),dp(10),dp(12),dp(10));refresh.setBackground(round(PANEL,dp(14),LINE));
        refresh.setOnClickListener(v->{WeatherWorker.enqueueNow(this);Toast.makeText(this,"Canlı veriler yenileniyor",Toast.LENGTH_SHORT).show();});
        top.addView(refresh);root.addView(top);

        TextView intro=label("40 widget'ı eklemeden önce gerçek tasarımlarıyla incele.",13,MUTED,false);
        intro.setPadding(dp(20),dp(2),dp(20),dp(3));root.addView(intro);
        updated=label("● CANLI VERİ · BAĞLANTI KONTROL EDİLİYOR",9,BLUE,true);
        updated.setPadding(dp(20),dp(8),dp(20),dp(12));root.addView(updated);

        ScrollView scroll=new ScrollView(this);scroll.setFillViewport(false);
        list=new LinearLayout(this);list.setOrientation(LinearLayout.VERTICAL);list.setPadding(dp(12),dp(3),dp(12),dp(28));
        scroll.addView(list);root.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        TextView foot=label("Önizlemeler cihazında kayıtlı verilerle 30 saniyede bir yenilenir. Ana ekrana ekleme işlemini Android başlatıcısı onaylar.",10,MUTED,false);
        foot.setPadding(dp(18),dp(10),dp(18),dp(18));root.addView(foot);
        setContentView(root);
    }

    private void renderCards(){
        if(list==null)return;
        SharedPreferences prefs=getSharedPreferences("azmet_widget_data",MODE_PRIVATE);
        JSONObject w=json(prefs.getString("weather","{}")),a=json(prefs.getString("air","{}"));
        JSONObject n=json(prefs.getString("news","{}")),c=json(prefs.getString("cnr","{}")),q=json(prefs.getString("quake","{}"));
        String city=prefs.getString("city","MALATYA"),stamp=prefs.getString("updated","");
        boolean live=w.optJSONObject("current")!=null;
        updated.setText((live?"● CANLI VERİ":"● VERİ BEKLENİYOR")+"   ·   "+city+(stamp.isEmpty()?"":"   ·   "+stamp));
        list.removeAllViews();
        for(int row=0;row<20;row++){
            LinearLayout pair=new LinearLayout(this);pair.setOrientation(LinearLayout.HORIZONTAL);pair.setGravity(Gravity.TOP);
            pair.addView(card(row*2,w,a,n,c,q,prefs,city,stamp),new LinearLayout.LayoutParams(0,dp(184),1));
            ViewSpace gap=new ViewSpace(this);pair.addView(gap,new LinearLayout.LayoutParams(dp(9),1));
            pair.addView(card(row*2+1,w,a,n,c,q,prefs,city,stamp),new LinearLayout.LayoutParams(0,dp(184),1));
            LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(-1,dp(184));lp.bottomMargin=dp(9);list.addView(pair,lp);
        }
    }

    private LinearLayout card(int index,JSONObject w,JSONObject a,JSONObject n,JSONObject c,JSONObject q,SharedPreferences prefs,String city,String stamp){
        WidgetValue val=WidgetValues.get(index,w,a,n,c,q,prefs);
        LinearLayout card=new LinearLayout(this);card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(12),dp(11),dp(12),dp(10));card.setBackground(round(PANEL,dp(18),LINE));
        LinearLayout brand=new LinearLayout(this);brand.setGravity(Gravity.CENTER_VERTICAL);
        TextView mark=label("AZMET®",8,BLUE,true);brand.addView(mark,new LinearLayout.LayoutParams(0,-2,1));
        TextView live=label("●",9,w.optJSONObject("current")!=null?0xFF6EE7B7:0xFFFBBF24,true);brand.addView(live);card.addView(brand);
        TextView title=label(WidgetSpecs.TITLES[index],9,0xFFD7E9F8,true);title.setMaxLines(1);title.setPadding(0,dp(5),0,dp(6));card.addView(title);
        LinearLayout valueRow=new LinearLayout(this);valueRow.setGravity(Gravity.CENTER_VERTICAL);
        TextView icon=label(val.icon,25,val.accent,true);icon.setGravity(Gravity.CENTER);
        valueRow.addView(icon,new LinearLayout.LayoutParams(dp(38),dp(42)));
        TextView value=label(val.value,20,TEXT,true);value.setSingleLine(true);value.setEllipsize(android.text.TextUtils.TruncateAt.END);
        valueRow.addView(value,new LinearLayout.LayoutParams(0,-2,1));card.addView(valueRow);
        TextView detail=label(val.detail,9,MUTED,false);detail.setMaxLines(2);detail.setMinHeight(dp(28));detail.setPadding(0,dp(3),0,0);card.addView(detail);
        TextView footer=label(city+" · "+(stamp.isEmpty()?"GÜNCEL":stamp),7,0xFF6E8CA8,true);footer.setPadding(0,dp(4),0,dp(6));card.addView(footer);
        Button add=new Button(this);add.setText("ANA EKRANA EKLE");add.setTextSize(8);add.setAllCaps(false);add.setTextColor(0xFFE8F7FF);
        add.setTypeface(Typeface.DEFAULT,Typeface.BOLD);add.setPadding(0,0,0,0);add.setBackground(round(0xFF12456A,dp(10),0xFF347FA9));
        add.setOnClickListener(v->pinWidget(index));card.addView(add,new LinearLayout.LayoutParams(-1,dp(32)));
        return card;
    }

    private void pinWidget(int index){
        try{
            AppWidgetManager manager=AppWidgetManager.getInstance(this);
            if(!manager.isRequestPinAppWidgetSupported()){
                Toast.makeText(this,"Başlatıcı doğrudan eklemeyi desteklemiyor. Ana ekrana basılı tutup Widget'lar menüsünü aç.",Toast.LENGTH_LONG).show();return;
            }
            Class<?> provider=Class.forName(WidgetRegistry.PROVIDERS[index]);
            boolean sent=manager.requestPinAppWidget(new ComponentName(this,provider),null,null);
            Toast.makeText(this,sent?WidgetSpecs.LABELS[index]+" için ekleme isteği gönderildi.":"Başlatıcı ekleme isteğini kabul etmedi.",Toast.LENGTH_SHORT).show();
        }catch(Exception e){Toast.makeText(this,"Widget eklenemedi: "+e.getMessage(),Toast.LENGTH_LONG).show();}
    }

    private JSONObject json(String value){try{return new JSONObject(value);}catch(Exception e){return new JSONObject();}}
    private TextView label(String s,int size,int color,boolean bold){
        TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(color);
        if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;
    }
    private GradientDrawable round(int color,int radius,int stroke){
        GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(radius);
        if(stroke!=0)d.setStroke(dp(1),stroke);return d;
    }
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}

    private static class ViewSpace extends android.view.View{ViewSpace(Activity a){super(a);}}
}
