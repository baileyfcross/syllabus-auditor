"""Regression tests for the root VERSION release pipeline (no dependencies)."""
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

PATCH_ROOT = Path(__file__).resolve().parents[1]
NODE = shutil.which('node')


@unittest.skipUnless(NODE, 'Node.js required for Tailwind and version build tooling')
class UnifiedVersionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        for path in ['tools/sync-version.mjs', 'package.json', 'VERSION']:
            dest = self.root / path
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(PATCH_ROOT / path, dest)
        (self.root / 'packaging/windows').mkdir(parents=True)
        (self.root / 'app').mkdir(parents=True)
        (self.root / 'app/main.py').write_text(
            "from . import desktop_auth\n"
            "app=FastAPI(title='Syllabus Auditor',version='1.0.0',docs_url=None,redoc_url=None)\n"
            "def health(): return {'version':'1.0.0'}\n"
            "def bootstrap(): return {'version': '1.0.0'}\n"
        )
        (self.root / 'package-lock.json').write_text(json.dumps({
            'name':'syllabus-auditor-ui','version':'1.0.0','lockfileVersion':3,
            'packages':{'':{'name':'syllabus-auditor-ui','version':'1.0.0'},'node_modules/tailwindcss':{'version':'4.3.5'}}
        }, indent=2)+'\n')

    def tearDown(self):
        self.tmp.cleanup()

    def invoke(self, *args):
        return subprocess.run([NODE, str(self.root / 'tools/sync-version.mjs'), *args],
                              cwd=self.root, text=True, capture_output=True)

    def test_all_files_follow_version(self):
        (self.root/'VERSION').write_text('2.3.4\n')
        result = self.invoke('sync')
        self.assertEqual(result.returncode, 0, result.stderr)
        package = json.loads((self.root/'package.json').read_text())
        lock = json.loads((self.root/'package-lock.json').read_text())
        self.assertEqual(package['version'],'2.3.4')
        self.assertEqual(lock['version'],'2.3.4')
        self.assertEqual(lock['packages']['']['version'],'2.3.4')
        self.assertEqual(lock['packages']['node_modules/tailwindcss']['version'],'4.3.5')
        self.assertIn('#define AppVersion "2.3.4"',(self.root/'packaging/windows/version.iss').read_text())
        resource=(self.root/'packaging/windows/windows-version-info.txt').read_text()
        self.assertIn('filevers=(2, 3, 4, 0)',resource)
        self.assertIn("StringStruct('ProductVersion', '2.3.4')",resource)
        main=(self.root/'app/main.py').read_text()
        self.assertIn('from .version import APP_VERSION',main)
        self.assertIn('version=APP_VERSION',main)
        self.assertEqual(main.count("'version':APP_VERSION")+main.count("'version': APP_VERSION"),2)
        self.assertIn("APP_VERSION = '2.3.4'",(self.root/'app/version.py').read_text())
        self.assertEqual(self.invoke('check').returncode,0)
        # No duplicate imports or changed application source after repeated syncs.
        self.assertEqual(self.invoke('sync').returncode,0)
        self.assertEqual(main,(self.root/'app/main.py').read_text())

    def test_check_fails_when_manifest_is_stale(self):
        (self.root/'VERSION').write_text('3.4.5\n')
        self.assertNotEqual(self.invoke('check').returncode,0)
        self.assertEqual(self.invoke('sync').returncode,0)
        self.assertEqual(self.invoke('check').returncode,0)

    def test_invalid_version_is_rejected(self):
        (self.root/'VERSION').write_text('v1.3.0\n')
        self.assertNotEqual(self.invoke('sync').returncode,0)


if __name__=='__main__':
    unittest.main()
