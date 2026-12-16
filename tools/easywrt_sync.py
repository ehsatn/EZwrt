"""Merge stable Zirgozar releases into EasyWRT and assemble verified OpenWrt IPKs."""
import argparse
import copy
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import subprocess
import tarfile
import tempfile
import traceback
from datetime import datetime, timezone

UP = 'dreamboxone/zirgozar'
OWN = 'ehsatn/EZwrt'
DEST = 'https://github.com/' + OWN + '.git'
ARCH = 'arm_cortex-a7_neon-vfpv4'
BASE = 'bc6b3f15139e315ff4fd54fcd967f22e03c88b61'
ROOT = Path(os.environ.get('LOCALAPPDATA', Path.home() / '.local/share')) / 'EasyWRT'
LUCi = 'package/luci-app-zirgozar/root/'
R = 'www/luci-static/resources/'
MODULES = {'quality','gaming','routing','family','modem','safety','home'}
MODULE_DIR = LUCi+'usr/share/easywrt/'
FILES = {
    **{'package/zirgozar/files/'+name: 'usr/libexec/'+name
       for name in ('zgz-common.sh','zgz-led','zgz-mkconfig')},
    'package/zirgozar/files/zgz-probe': 'usr/libexec/zgz-probe',
    'package/zirgozar/files/zgz-cores': 'usr/libexec/zgz-cores',
    'package/zirgozar/files/luci.zirgozar_clients': 'usr/libexec/rpcd/luci.zirgozar_clients',
}
GUARD = [LUCi + R + 'zirgozar/' + name for name in
         ('ui.js','theme.css','ezwrt.png','status.js','clients.js')] + [
    LUCi + R + 'view/zirgozar/users/details.js',
    LUCi + R + 'view/zirgozar/users/diagnostics.js',
    LUCi + R + 'view/zirgozar/users/modems.js',
    LUCi + R + 'view/zirgozar/users/network.js',
    LUCi + 'usr/share/luci/menu.d/luci-app-zirgozar.json',
    LUCi + 'usr/share/rpcd/acl.d/luci-app-zirgozar.json',
    LUCi+R+'zirgozar/center.css', LUCi+R+'view/zirgozar/users/center.js', LUCi+'etc/init.d/easywrt',
    *[MODULE_DIR+name+'.sh' for name in sorted(MODULES|{'core','tick'})],
    *FILES,
    'tools/preview', 'tools/easywrt_sync.py']
os.environ.update(GIT_TERMINAL_PROMPT='0', GH_PROMPT_DISABLED='1', GCM_INTERACTIVE='Never')

def require(ok, message):
    if not ok:
        raise RuntimeError(message)

def run(*args, cwd=None, binary=False):
    p = subprocess.run(args,cwd=cwd,capture_output=True,timeout=240)
    if p.returncode:
        raise RuntimeError(str(args[:3]) + ' ' + (p.stdout+p.stderr).decode(errors='replace')[-1800:])
    return p.stdout if binary else p.stdout.decode().strip()

def api(endpoint):
    return json.loads(run('gh','api','repos/'+endpoint))

def digest(data):
    return hashlib.sha256(data).hexdigest()

def members(data):
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as archive:
        result = {}
        for m in archive:
            require(m.name not in result and not m.name.startswith('/') and '..' not in Path(m.name).parts, 'Bad archive path')
            result[m.name] = (copy.copy(m), archive.extractfile(m).read() if m.isfile() else None)
        return result

def archive(items, changes):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf,mode='w',format=tarfile.GNU_FORMAT) as tar:
        for name in sorted(items.keys() | changes.keys()):
            m, content = items.get(name,(tarfile.TarInfo(name),None))
            if name=='./etc/init.d/easywrt' and name not in items:
                m.mode=0o755
            if name in changes:
                require(m.isfile(), 'Non-file replacement '+name)
                content=changes[name]
                m.size=len(content)
            tar.addfile(m, io.BytesIO(content) if content is not None else None)
    return gzip.compress(buf.getvalue(),mtime=0)

def package(data, overlay, version):
    outer=members(data)
    payload=members(outer['./data.tar.gz'][1])
    control=members(outer['./control.tar.gz'][1])
    meta=control['./control'][1].decode()
    require('Version: '+version+'\n' in meta, 'IPK version mismatch')
    delta=0
    for name,(expected,new) in overlay.items():
        current=payload.get(name,(None,None))[1]
        require(current==expected, 'Base IPK differs from release source: '+name)
        delta+=len(new)-len(current or b'')
    meta=meta.replace('https://github.com/'+UP,'https://github.com/'+OWN)
    meta=re.sub(r'Installed-Size: (\d+)',lambda m:'Installed-Size: '+str(int(m[1])+delta),meta)
    meta=re.sub(r'^Maintainer: .*','Maintainer: EasyWRT',meta,flags=re.M)
    updated={n:v for n,(_,v) in overlay.items()}
    content=archive(payload,updated)
    result=archive(outer,{'./data.tar.gz':content,'./control.tar.gz':archive(control,{'./control':meta.encode()})})
    final=members(members(result)['./data.tar.gz'][1])
    require(final.keys()==payload.keys()|updated.keys(),'Package entries changed')
    for n,(m,b) in final.items():
        if n in payload:
            old,raw=payload[n]
            require((m.mode,m.uid,m.gid,m.linkname)==(old.mode,old.uid,old.gid,old.linkname),'Changed metadata '+n)
        else:
            raw=None
        require(b==updated.get(n,raw),'Failed package verification '+n)
    return result

def integrate(git, repo, source, tag):
    message='Sync Zirgozar '+tag+' [skip ci]'
    try:
        git('merge','--no-ff','--no-edit','-m',message,source)
    except RuntimeError:
        # A reviewed test refactor switched from extracted functions to sharedHelpers.
        # Resolve only the exact two reviewed blobs. Never discard unknown changes.
        path='test/test-ui.js'
        if (git('diff','--name-only','--diff-filter=U')!=path or
                git('rev-parse',':2:'+path)!='0ff25e7a0e196cdf3efb231af17bedeea684b8b9' or
                git('rev-parse',':3:'+path)!='0083f2e7b2896d4d166e7a8592e0a77084578bbe'):
            raise
        test=git('show',':3:'+path,binary=True).decode()
        test=test.replace("null, 'auto'", "null, 'light'").replace("'old', 'auto'", "'old', 'light'")
        test=test.replace("}).themeMode(), 'auto'", "}).themeMode(), 'light'")
        test=test.replace("preference follows LuCI", "preference uses EasyWRT light mode").replace("follow by default","light by default")
        (repo/path).write_bytes(test.encode())
        git('add','--',path)
        git('commit','-qm',message)

def sync(publish, local_build=False, modules=None):
    if modules is not None:
        require(local_build and modules<=MODULES, 'Choose supported modules only with --local-build')
        if modules & {'gaming','family'}:
            modules.add('quality')
    require(not (local_build and publish),'A rebuild must stay local')
    release=api(UP+'/releases/latest')
    tag=release['tag_name']
    require(re.fullmatch(r'v\d+\.\d+\.\d+-r\d+',tag) and not release['prerelease'],'Invalid release')
    version=tag[1:]
    destination=api(OWN)
    require(destination['full_name']==OWN and destination['default_branch']=='master','Unexpected destination')
    existing=api(OWN+'/releases?per_page=5')
    for item in ([] if local_build else existing):
        if item['tag_name']==tag and not item['draft']:
            return tag+' already published'
        if not item['draft'] and not item['prerelease']:
            require(tuple(map(int,re.findall(r'\d+',item['tag_name']))) < tuple(map(int,re.findall(r'\d+',tag))),'Refusing rollback')
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        repo=Path(folder)
        def git(*args,**kw):
            return run('git',*args,cwd=repo,**kw)
        git('init','-q')
        git('config','core.autocrlf','false')
        git('config','user.name','EasyWRT release')
        git('config','user.email','ehsatn@users.noreply.github.com')
        git('fetch','-q','--no-tags',DEST,'refs/heads/master')
        git('checkout','-q','--detach','FETCH_HEAD')
        before=git('rev-parse','HEAD')
        git('fetch','-q','--no-tags','https://github.com/'+UP+'.git','refs/tags/'+tag)
        source=git('rev-parse','FETCH_HEAD^{commit}')
        git('merge-base','--is-ancestor',BASE,source)
        common=git('merge-base',before,source)
        require(not git('diff','--name-only',common,source,'--','tools/easywrt_sync.py','tools/preview'),'Upstream touches local automation')
        integrate(git, repo, source, tag)
        for name in git('diff','--name-only',before,'HEAD','--',*GUARD).splitlines():
            # The upstream UI build number is expected to change on every release.
            def normalized(ref):
                blob=git('show',ref+':'+name,binary=True)
                if name.endswith('/ui.js'):
                    blob=re.sub(rb"(?m)^var BUILD = '[0-9.]+-r[0-9]+';",b'',blob)
                return re.sub(rb"(?m)^/\* Copyright [^\n]+\*/\n",b"",blob)
            require(normalized(before)==normalized('HEAD'),'Review changes to '+name)
        head=git('rev-parse','HEAD')
        changes=git('diff','--name-only',source,head,'--','package').splitlines()
        overlay={}
        for path in changes:
            dest=path[len(LUCi):] if path.startswith(LUCi) else FILES.get(path)
            require(dest,'Unmapped package change '+path)
            old=git('show',source+':'+path,binary=True) if git('ls-tree',source,'--',path) else None
            overlay['./'+dest]=(old,git('show','HEAD:'+path,binary=True))
        for path in GUARD:
            if path.startswith('package/'):
                require(path in changes,'Missing customization '+path)
        for name in ('ui','status','../view/zirgozar/appearance','../view/zirgozar/node','../view/zirgozar/nodes','clients','i18n','lang_ru','lang_zh','../view/zirgozar/users/diagnostics','../view/zirgozar/users/modems','../view/zirgozar/users/network','../view/zirgozar/users/center','../view/zirgozar/users/details'):
            run('node','--check',LUCi+R+'zirgozar/'+name+'.js',cwd=repo)
        for path in ('install.sh','package/zirgozar/files/zgz-cores'):
            require(OWN in (repo/path).read_text('utf8'),'Updater lost fork destination')
        for path in repo.glob(LUCi+'usr/share/**/*.json'):
            json.loads(path.read_bytes())
        run('node','--experimental-permission','--allow-fs-read=.', 'test/test-ui.js',cwd=repo)
        shell=Path(os.environ['ProgramFiles'])/'Git/bin/bash.exe' if os.name=='nt' else 'bash'
        for path in [*FILES,'install.sh',LUCi+'etc/init.d/easywrt',*repo.glob(MODULE_DIR+'*.sh')]:
            run(shell,'-n',path,cwd=repo)
        require(not git('diff','--name-only',before,head,'--','test/test-client-schedule.sh'),'Schedule test changed')
        # Run the installed, trusted policy fixture, never a downloaded shell test.
        run(shell,Path(__file__).with_name('test-modules.sh') if Path(__file__).with_name('test-modules.sh').exists()
            else Path(__file__).resolve().parents[1]/'test/test-modules.sh',cwd=repo)
        run(shell,Path(__file__).with_name('test-network.sh') if Path(__file__).with_name('test-network.sh').exists()
            else Path(__file__).resolve().parents[1]/'test/test-network.sh',cwd=repo)
        run(shell,Path(__file__).with_name('test-modems.sh') if Path(__file__).with_name('test-modems.sh').exists()
            else Path(__file__).resolve().parents[1]/'test/test-modems.sh',cwd=repo)
        run(shell,Path(__file__).with_name('test-client-schedule.sh') if Path(__file__).with_name('test-client-schedule.sh').exists()
            else Path(__file__).resolve().parents[1]/'test/test-client-schedule.sh',cwd=repo)
        out=ROOT/(tag+"-local-"+before[:8] if local_build else tag)
        if modules is not None:
            out=out/('-'.join(sorted(modules)) or 'minimal')
            for module in MODULES-modules:
                overlay.pop('./usr/share/easywrt/'+module+'.sh')
        out.mkdir(parents=True,exist_ok=True)
        assets={a['name']:a for a in release['assets']}
        files={}
        for name in ('zirgozar_'+version+'_'+ARCH+'.ipk','luci-app-zirgozar_'+version+'_all.ipk'):
            asset=assets[name]
            data=run('gh','api','repos/'+UP+'/releases/assets/'+str(asset['id']),'-H','Accept: application/octet-stream',binary=True)
            require('sha256:'+digest(data)==asset['digest'],'Upstream digest mismatch')
            files[name]=package(data,overlay if name.startswith('zirgozar_') else {},version)
        files['SHA256SUMS']=''.join(digest(v)+'  '+k+'\n' for k,v in files.items()).encode()
        for name,data in files.items():
            (out/name).write_bytes(data)
        if not publish:
            return 'Verified '+str(out)
        require(api(OWN+'/actions/permissions')['enabled'] is False,'Disable Actions on the fork before publishing')
        require(run('git','ls-remote','--heads',DEST,'master').split()[0]==before,'Destination moved')
        if head!=before:
            git('-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push',DEST,'HEAD:refs/heads/master')
        notes=('EasyWRT for OpenWrt 24.10, '+ARCH+' only. Built from '+UP+' '+tag+' ('+source+
               ') with EasyWRT UI and device features. Includes upstream binaries. Tested offline. Back up before installing. No APK.')
        draft=next((x for x in existing if x['tag_name']==tag and x['draft']),None)
        if draft:
            require(draft['target_commitish']==head and draft['name']=='EasyWRT '+tag,'Unrelated draft')
            run('gh','release','upload',tag,'-R',OWN,'--clobber',*[out/n for n in files])
        else:
            run('gh','release','create',tag,'-R',OWN,'--draft','--target',head,'--title','EasyWRT '+tag,'--notes',notes,*[out/n for n in files])
        draft=next(x for x in api(OWN+'/releases?per_page=10') if x['tag_name']==tag and x['draft'])
        require({a['name']:a['digest'] for a in draft['assets']}=={k:'sha256:'+digest(v) for k,v in files.items()},'Draft digest mismatch')
        run('gh','release','edit',tag,'-R',OWN,'--draft=false','--latest')
        return 'Published '+tag+' '+head

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--publish',action='store_true')
    parser.add_argument('--local-build',action='store_true')
    parser.add_argument('--modules', nargs='*',choices=sorted(MODULES))
    args=parser.parse_args()
    ROOT.mkdir(parents=True,exist_ok=True)
    try:
        result=sync(args.publish,args.local_build,None if args.modules is None else set(args.modules))
    except Exception:
        result=traceback.format_exc()
        raise
    finally:
        with (ROOT/'sync.log').open('a',encoding='utf8') as log:
            print(datetime.now(timezone.utc),result,file=log)
        print(result)
