import { Component } from 'react'
import type { ReactNode } from 'react'
import brandUrl from '../../../res/frontend/icons/quillkit.svg'
import { MotionTrack } from './MotionTrack.tsx'
import { ProductCarousel } from './ProductCarousel.tsx'

/** @anchor preview-site */
export class PreviewPage extends Component {
  private static readonly builtAt: string = '本地开发'
  /** @anchor preview-site */
  declare private readonly nominal: never
  public override render(): ReactNode {
    return (
      <main className="site" data-page="preview-site" id="top">
        <header>
          <a href="#top" className="brand">
            <img src={brandUrl} width="38" height="38" alt="" />
            QuillKit
          </a>
          <nav aria-label="主导航">
            <a href="#translation">双向转译</a>
            <a href="#views">视图设计</a>
            <a href="#mcp">MCP 编辑</a>
            <a href="#visual">视觉反馈</a>
            <a href="#quality">验证</a>
            <a href="#evidence">使用记录</a>
            <a href="#docs">文档</a>
          </nav>
        </header>
        <MotionTrack
          sectionId="proof"
          trackId="canvas"
          className="workbench"
          stageClassName="spread"
        >
          <div className="intro">
            <h1>
              让通用 AI 读懂
              <br />
              UGC 游戏工程
            </h1>
            <p>
              游戏用一门 AI 很少见过的语言编写。要让它接手开发，我先把工程翻译成它熟悉的
              TypeScript，再让它看见每次修改的结果。
            </p>
            <a className="primary" href="#language">
              从一行脚本说起
            </a>
            <a href="#visual">为什么要渲染预览？</a>
          </div>
          <ProductCarousel />
        </MotionTrack>
        <article>
          <section id="language" className="chapter">
            <h2>写得出算法，却写不对一段关卡逻辑</h2>
            <div>
              <p>
                到 2025 年底，我用大模型写日常代码时，已经很少遇到纯粹的语法错误。换到 UGC
                游戏平台，模型还要同时处理平台语法、状态读取和多层条件判断。
              </p>
              <figure className="sample">
                <figcaption>《兔兔回家》的关卡星级计算</figcaption>
                <pre>
                  <code>{`Long twoStarLimit=fun long.add(var optimalMoves:Long 6)
if{fun long.gt(var moves:var optimalMoves)
  if{fun long.lt(var moves:var twoStarLimit)
    Long stars=fun create.long(Long 2)
  }
}
if{fun long.lt(var life:Long 3)
  Long stars=fun create.long(Long 2)
}
if{fun long.lte(var moves:var optimalMoves)
  if{fun long.equal(var life:var initialLife)
    Long stars=fun create.long(Long 3)
  }
}`}</code>
                </pre>
              </figure>
              <p>
                这段代码来自 CreatAI 的自研脚本语言 BeScript。变量声明要带类型，函数调用写成
                <code>fun 类型.方法</code>，实参之间用冒号分隔，分支则用{' '}
                <code>if&#123;...&#125;</code>
                表达。多条规则交叠时，改动需要保住原有条件和执行顺序。
              </p>
              <p>
                不少 UGC
                平台都有自己的领域特定语言（DSL）。公开代码少，模型见过的写法也少。开发者要连续改几十处，还要保住已有逻辑，每一次语法失误都会打断工作。
              </p>
              <aside>
                <a href="https://arxiv.org/abs/2611.05168">DSL-Bench</a> 用 7 个模型测试了 18 种
                DSL，平均语法通过率为 31.37%，语义通过率为 11.64%。
              </aside>
            </div>
          </section>
          <MotionTrack
            sectionId="translation"
            trackId="workflow"
            className="translation"
            stageClassName="spread"
          >
            <div>
              <h2>能不能换一门语言，编辑同一份工程？</h2>
              <p>
                一种办法是教模型学会 DSL。微调需要数据和可训练的模型，Few-Shot
                可以在提示中放入例子。随着任务变复杂，挑选示例、组织上下文也可能需要专门维护一套
                Agent。
              </p>
              <p>
                我希望能自由更换模型，包括闭源模型。于是我选了另一条路，在语料丰富的语言里划出一个语法子集，把原生脚本投影成一份可以编辑的视图。
              </p>
              <p>
                模型修改视图，QuillKit
                负责检查并反向转译。重新打开游戏编辑器，读到的依然是平台原生文件。
              </p>
            </div>
            <figure className="roundtrip">
              <figcaption>把关卡星级规则投影到 TypeScript，再写回 BeScript</figcaption>
              <ol>
                <li>
                  读取原生脚本中的步数阈值和嵌套分支
                  <pre>
                    <code>{`Long twoStarLimit=fun long.add(var optimalMoves:Long 6)
if{fun long.gt(var moves:var optimalMoves)
  if{fun long.lt(var moves:var twoStarLimit)
    Long stars=fun create.long(Long 2)
  }
}`}</code>
                  </pre>
                </li>
                <li>
                  在 TypeScript 视图里把二星步数余量从 6 调到 8
                  <pre>
                    <code>{`const twoStarLimit = G.long.add(optimalMoves, new BeLong.Const(8n))
if (G.long.gt(moves, optimalMoves)) {
  if (G.long.lt(moves, twoStarLimit)) {
    stars = new BeLong.Const(2n)
  }
}`}</code>
                  </pre>
                </li>
                <li>
                  校验通过后将修改写回原生常量
                  <pre>
                    <code>{`Long twoStarLimit=fun long.add(var optimalMoves:Long 8)`}</code>
                  </pre>
                </li>
              </ol>
              <details>
                <summary>两种利用高资源语言的思路</summary>
                <p>
                  <a href="https://arxiv.org/abs/2308.09895">MultiPL-T</a> 把 Python
                  代码转成训练样本，再用测试筛选。
                  <a href="https://arxiv.org/abs/2406.03003">LLMLift</a> 用 Python 表达目标 DSL
                  的操作，并验证转换前后的程序是否等价。QuillKit
                  还需要让已有工程能反复读入、编辑和写回。
                </p>
              </details>
            </figure>
          </MotionTrack>
          <section id="views" className="chapter">
            <h2>为什么选 TypeScript？</h2>
            <div>
              <p>
                我希望把平台规则放在模型写代码的地方。方法能接收什么参数、一个零件有哪些公开方法，最好读取声明就能知道，改错了还能立刻得到编译器的提示。
              </p>
              <p>
                选型时，我把静态检查和声明工具放在一起考虑，因此在 Python、JavaScript 和 TypeScript
                之间选了
                TS。泛型和条件类型还能表达更细的关系。比如调用跨零件方法时，目标零件决定了有哪些方法可以选。
              </p>
              <p>
                还有一个当时没用上的优势。TS
                与前端生态联系紧密，后来我开始处理游戏界面，脚本和布局就能共用一套语言工具。
              </p>
              <h3>哪些信息值得留在代码里？</h3>
              <p>
                如果转一圈就丢掉一个引用，视图再好读也没法放心改。反过来，如果把每个文件
                ID、默认参数和浮点尾数都展开，模型读完一屏，可能只看到了几次调用。
              </p>
              <p>
                我给视图定了一条检验标准。原文经过往返转换，未经修改的内容要能按字节还原。做局部修改时，还要能找到它所属的脚本、事件和零件。
              </p>
              <ol className="evolution">
                <li>
                  <strong>先让一行代码往返。</strong>第一版只有 SDK
                  声明和逐行映射，先跑通了脚本编辑。那时还改不了 UI。
                </li>
                <li>
                  <strong>把数据写得像人会写的样子。</strong>能还原同一个单精度值时，就把{' '}
                  <code>0.10000000149011612</code> 写成 <code>0.1</code>
                  。枚举显示成员名，文件引用让人能按名称和路径找到资源。
                </li>
                <li>
                  <strong>解决视图自己制造的冲突。</strong>
                  两个脚本在不同组里可以同名，放进一个类却撞了名。重新安排事件注册和方法的表达后，组的归属得以保留，冗余的名称前缀也能去掉。
                </li>
                <li>
                  <strong>让语法多承担一点。</strong>
                  用变量、作用域和方法调用直接表达关系。公共签名放进
                  SDK，跨零件引用按需查询，业务代码留给游戏逻辑。
                </li>
              </ol>
            </div>
          </section>
          <section id="mcp" className="chapter">
            <h2>代码写对了，怎么还会改不进去？</h2>
            <div>
              <p>
                模型已经知道要把 0.5 改成
                0.25，甚至连替换后的代码都写对了。可它在复述原文时，少抄了两个空格。工具找不到那一行，整次编辑就失败了。
              </p>
              <p>
                实际用下来，我经常看到这种很容易修正的小差错。于是我重新设计了 Agent 通过 MCP
                编辑工程时，究竟要填什么、会收到什么，以及工具该怎样寻找原文。
              </p>
              <h3>让模型沿用熟悉的编辑方式</h3>
              <p>
                编辑入口直接参考了 Claude Code 的 Edit
                工具。给出目标路径、要替换的原文和新内容，就能描述一次局部修改。这套参数结构已经在大量编程任务中用过。对于在后训练中专门练习过类似调用的模型，沿用熟悉的写法也有助于提高一次调用成功的概率。
              </p>
              <figure className="sample">
                <figcaption>一次局部编辑的三个必填参数</figcaption>
                <dl className="patch-fields">
                  <dt>view_path</dt>
                  <dd>要编辑的视图路径</dd>
                  <dt>old_string</dt>
                  <dd>
                    new BeFloat.Const(<mark>0.5</mark>)
                  </dd>
                  <dt>new_string</dt>
                  <dd>
                    new BeFloat.Const(<mark>0.25</mark>)
                  </dd>
                </dl>
              </figure>
              <h3>让每次返回都能帮上下一步</h3>
              <p>
                编辑成功，模型需要知道改了哪里。匹配失败，它更需要知道第几处出了问题、该回去读哪几行。重复的路径、空字段和层层嵌套的
                JSON 会淹没这些信息。
              </p>
              <p>
                我借鉴了 TOON 紧凑表达数据的思路，只把部分嵌套信息内联，整体仍然使用
                JSON。公共规则交代一次，同一事实只返回一次，诊断和图片按这次修改的实际结果提供。
              </p>
              <h3>只在能确定位置时容错</h3>
              <p>
                单处编辑先逐字找原文。找不到时，先统一换行，再尝试忽略每行开头的缩进，最后核对
                Unicode 转义和实际字符的两种写法。例如，<code>&#92;u5173&#92;u5361</code>{' '}
                和「关卡」可以指向同一段文字。
              </p>
              <p>
                一旦出现多个候选位置，工具就把冲突交还给模型，让它读回上下文、补足原文。定位成功后，新内容仍要经过语法和平台规则校验。
              </p>
            </div>
          </section>
          <section id="visual" className="chapter">
            <h2>写得出布局，为什么还要看图？</h2>
            <div>
              <p>
                第一次给游戏 UI 做编辑视图，我选了
                XML。父子关系、尺寸和锚点都能写得很清楚，实际效果却很差。
              </p>
              <p>
                看看《兔兔回家》第 90
                关。棋盘下方要同时放下关卡目标、两张动物卡片和步数，下面还有一排按钮。只读尺寸和锚点，很难判断哪条说明会挤到下一行，哪张卡片又会挡住按钮。
              </p>
              <a className="inspect" href="#proof">
                对照两款游戏的实机画面
              </a>
              <h3>第一次让模型看见自己的修改</h3>
              <p>
                我用渲染脚本和无头浏览器生成可以直接打开的
                HTML，把画面交给多模态模型。它能看出文字被裁掉、图标挤在一起，再回去改布局。这一步带来的改善，比反复解释坐标规则明显得多。
              </p>
              <aside>
                <a href="https://arxiv.org/abs/2604.05839">视觉反馈与前端代码生成研究</a> 在 WebDev
                Arena 的网页任务中让视觉模型反复评估渲染结果，三轮后性能提升最高达 17.8%。
              </aside>
              <h3>从 XML 到 TSX，从浏览器到 CPU</h3>
              <p>
                用 TypeScript 重构时，我放弃了手动打开独立 HTML 的方式。现在 Host 在 Node 中用 CPU
                渲染，读取工程里的贴图、调色板和布局，配合固定字体，直接生成第 0 秒的 PNG。
              </p>
              <p>
                布局也改用
                TSX。每个节点能填哪些属性、枚举有哪些取值，都由类型声明约束。写错字段时编译器就能指出来，排版问题则交给画面回答。开发者在
                VS Code 里还能选中节点，对照它的原点和父级锚点。
              </p>
            </div>
          </section>
          <section id="quality" className="chapter">
            <h2>改完一行，模型能得到什么反馈？</h2>
            <div>
              <p>
                我把开发时反复遇到的问题整理成数十条 BeScript Lint
                规则，检查参数、引用和平台执行限制。但错误只出现在开发者的屏幕上，模型下一步仍可能沿着错误的方向继续写。
              </p>
              <p>
                参考 Claude Code 的 LSP 反馈方式，我把检查接到了每次修改之后。Agent
                直接收到编译诊断和 Lint
                提示。暂时悬空的引用可以在下一步补齐，无法转回原生结构的修改则会被拦下，出错的位置和原因随结果返回。
              </p>
              <h3>为什么放弃错误差分？</h3>
              <p>
                我一度希望只拦住本次新增的错误。可一次跨文件修改常常要分几步完成。先加调用、再补方法，中间就会多出一条诊断。在多种模型上，这套判断反而降低了编辑成功率。重构时我去掉了差分，让模型看到当前问题，保留必要的写回校验。
              </p>
              <p>
                至于事件何时触发、谁负责销毁界面实例、玩家数据怎样保存，这些问题很难塞进一个类型签名。我把它们整理成文档，由
                Skill 引导 Agent 按任务查阅。
              </p>
              <h3>编译通过了，结果算对了吗？</h3>
              <p>
                回到关卡星级计算。阈值改成 8 后，多出最优步数 7 步仍可获得两星，恰好多 8
                步则不满足严格小于条件。生命数少于 3
                时，规则会把星级设为两星。编译能检查表达式，运行断言再核对这些边界。
              </p>
              <table>
                <caption>星级规则 · 运行断言示例</caption>
                <thead>
                  <tr>
                    <th scope="col">步数</th>
                    <th scope="col">剩余生命</th>
                    <th scope="col">期望星级</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>最优步数</td>
                    <td>与初始生命相同</td>
                    <td>3</td>
                  </tr>
                  <tr>
                    <td>最优步数 + 7</td>
                    <td>不少于 3</td>
                    <td>2</td>
                  </tr>
                  <tr>
                    <td>最优步数 + 8</td>
                    <td>不少于 3</td>
                    <td>1</td>
                  </tr>
                  <tr>
                    <td>最优步数 + 8</td>
                    <td>少于 3</td>
                    <td>2</td>
                  </tr>
                </tbody>
              </table>
              <p>
                这个 UGC 平台缺少原生自动化测试入口。为了核对几个数字就加载整个 Unity
                引擎和场景，代价太高。于是我为数百个 SDK 方法实现了模拟，让 Agent
                可以运行单帧同步脚本，核对返回值和状态变化。涉及真实物理碰撞和场景时序的行为，留在游戏里验证。
              </p>
            </div>
          </section>
          <section id="evidence" className="chapter">
            <h2>真实调用记录</h2>
            <div>
              <p>以下是旧版工具的累计调用数据，成功率按成功次数除以总调用次数计算。</p>
              <dl className="history-metrics">
                <div>
                  <dt>修改 BeScript 视图</dt>
                  <dd>
                    <strong>4,157 / 4,801</strong>
                    <span>86.6%</span>
                  </dd>
                </div>
                <div>
                  <dt>批量修改视图</dt>
                  <dd>
                    <strong>3,021 / 3,577</strong>
                    <span>84.5%</span>
                  </dd>
                </div>
                <div>
                  <dt>读取 Lint 诊断</dt>
                  <dd>
                    <strong>969 / 977</strong>
                    <span>99.2%</span>
                  </dd>
                </div>
                <div>
                  <dt>重命名文件</dt>
                  <dd>
                    <strong>96 / 101</strong>
                    <span>95.0%</span>
                  </dd>
                </div>
              </dl>
              <p>
                新版提升了对通用 AI 的友好度，并移除了部分会导致失败的 Lint 差分处理。基于这些改进，
                预期成功率不会低于旧版；新版仍缺少足够调用量验证这一预期。
              </p>
            </div>
          </section>
        </article>
        <section className="closing" id="docs">
          <div className="spread">
            <div>
              <h2>把它用到游戏里</h2>
              <p>
                在我的开发实践中，多种通用模型，包括闭源模型，通过 MCP 接入 QuillKit
                后，已经能稳定地修改脚本，配合画面和断言修正问题，快速做出能运行的游戏原型。
              </p>
              <p>当前实现面向 CreatAI 游戏工程，可在 VS Code、Cursor 或 Pi 中使用。</p>
            </div>
            <nav aria-label="文档与项目">
              <a href="https://github.com/Lysander972/QuillKit#从源码构建和安装">构建与安装</a>
              <a href="https://github.com/Lysander972/QuillKit/tree/main/res/QuillKit">使用指南</a>
              <a href="/QuillKit/architecture/">工程架构</a>
              <a href="https://github.com/Lysander972/QuillKit">GitHub 仓库</a>
            </nav>
          </div>
        </section>
        <footer>
          <a href="#top">QuillKit · 回到顶部</a>
          <small>构建于 {PreviewPage.builtAt}</small>
        </footer>
      </main>
    )
  }
}
