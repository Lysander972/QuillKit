import json
from functools import partial
from pathlib import Path
from sphinx.util import logging
from sphinx_needs.data import SphinxNeedsData

logger = logging.getLogger(__name__)

project = 'Toolkit requirement traceability'
extensions = ['sphinx_needs']
needs_from_toml = 'ubproject.toml'
needs_build_json = True
root_doc = 'index'
language = 'zh_CN'
exclude_patterns = ['.venv/**']

def configure_sources(app, config):
    config.needs_import_keys['toolkit_sources'] = config.toolkit_sources_file
    sources = json.loads((Path(app.confdir) / config.toolkit_sources_file).read_text(encoding='utf-8'))
    config.needs_fields['anchors']['predicates'] = [
        (f"id == '{need_id}' and type == 'design'", body)
        for need_id, body in sources['anchors'].items()
    ]
    app.connect('write-started', partial(validate_design_bindings, tuple(sources['anchors'])))

def setup(app):
    app.add_config_value('toolkit_sources_file', '../_build/requirements/sources.json', 'env', types=[str])
    app.connect('config-inited', configure_sources, priority=20)
    app.connect('env-before-read-docs', purge_updated_needs)

def purge_updated_needs(app, env, docnames):
    data = SphinxNeedsData(env)
    for docname in docnames:
        data.remove_doc(docname)

def validate_design_bindings(need_ids, app, builder):
    needs = SphinxNeedsData(app.env).get_needs_view()
    for need_id in need_ids:
        if need_id not in needs or needs[need_id]['type'] != 'design':
            logger.warning('绑定目标不是同一需求图中的有效 design：%s', need_id,
                           type='toolkit', subtype='design_binding')
