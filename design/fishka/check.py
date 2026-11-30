import json
def L(h):
  h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
  c=[v/12.92 if v<=0.03928 else((v+.055)/1.055)**2.4 for v in c];return .2126*c[0]+.7152*c[1]+.0722*c[2]
def cr(a,b):a,b=L(a),L(b);return(max(a,b)+.05)/(min(a,b)+.05)
R=[("text/bg","text","bg",7),("text2/bg","text2","bg",4.5),("text/surface","text","surface",7),("onPrimary/primary","onPrimary","primary",4.5),("onSuccess/success","onSuccess","success",4.5),("dangerText/surface","dangerText","surface",4.5),("warnText/surface","warnText","surface",4.5),("border/surface","border","surface",3),("adjustText/adjustBg","adjustText","adjustBg",7),("timeUpText/timeUpBg","timeUpText","timeUpBg",4.5)]
k=json.load(open("kits.json"));bad=0;rows=[]
for t in k["themes"]:
  pl=min(max(cr(p,"#111111"),cr(p,"#FFFFFF")) for p in t["players"])
  for m in("light","dark"):
    s=t[m];row=[t["id"]+"/"+m]
    for n,a,b,th in R:
      v=cr(s[a],s[b]);row.append(v)
      if v<th:bad+=1;print("FAIL",t["id"],m,n,round(v,2))
    w=min(cr(s["warnTime"],p) for p in t["players"]);row+= [pl,w]
    if pl<4.5:bad+=1;print("FAIL players",t["id"],pl)
    if w<3:bad+=1;print("FAIL warnTime",t["id"],m,w)
    rows.append(row)
hdr=[r[0] for r in R]+["players best≥4.5","warnTime/players≥3"]
print("theme|"+"|".join(hdr))
for r in rows:print(r[0]+"|"+"|".join(f"{v:.2f}" for v in r[1:]))
print("FAILS",bad)
