import json,math
def lin(v):v/=255;return v/12.92 if v<=.04045 else((v+.055)/1.055)**2.4
def srgb(v):v=max(0,min(1,v));return 255*(12.92*v if v<=.0031308 else 1.055*v**(1/2.4)-.055)
M={"deutan":[[.367322,.860646,-.227968],[.280085,.672501,.047413],[-.011820,.042940,.968881]],"protan":[[.152286,1.052583,-.204868],[.114503,.786281,.099216],[-.003882,-.048116,1.051998]],"normal":[[1,0,0],[0,1,0],[0,0,1]]}
def lab(rgb):
  r,g,b=[lin(x) for x in rgb];X=(.4124*r+.3576*g+.1805*b)/.95047;Y=.2126*r+.7152*g+.0722*b;Z=(.0193*r+.1192*g+.9505*b)/1.08883
  f=lambda t:t**(1/3) if t>.008856 else 7.787*t+16/116;return(116*f(Y)-16,500*(f(X)-f(Y)),200*(f(Y)-f(Z)))
for t in json.load(open("kits.json"))["themes"]:
  out=[]
  for k,m in M.items():
    cs=[]
    for h in t["players"]:
      c=[int(h[i:i+2],16) for i in(1,3,5)];l=[lin(x) for x in c];s=[srgb(sum(m[i][j]*l[j] for j in range(3))) for i in range(3)];cs.append(lab(s))
    d=min((math.dist(cs[i],cs[j]),i,j) for i in range(6) for j in range(i+1,6));out.append(f"{k} minΔE={d[0]:.1f}({t['players'][d[1]]}~{t['players'][d[2]]})")
  print(t["id"],*out)
